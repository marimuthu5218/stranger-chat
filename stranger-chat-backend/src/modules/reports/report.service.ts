import mongoose from 'mongoose';
import { env } from '../../config/env.config';
import { redisClient } from '../../config/redis.config';
import { HTTP_STATUS } from '../../shared/constants/http-status';
import { AppError } from '../../shared/errors/app-error';
import { logger } from '../../shared/utils/logger';
import { getIO } from '../../sockets/socket.server';
import { GuestSessionModel } from '../auth/guest-session.model';
import { ConversationModel } from '../chat/conversation.model';
import { MessageModel } from '../chat/message.model';
import { chatService } from '../chat/chat.service';
import { MATCH_KEYS, matchQueue } from '../matchmaking/match.queue';
import { BlockModel } from '../users/block.model';
import { UserModel } from '../users/user.model';
import { BanModel } from './ban.model';
import { ModerationActorType, ModerationLogModel } from './moderation-log.model';
import { ReportModel, ReportReason } from './report.model';

const AUTO_TEMP_BAN_REPORT_THRESHOLD = 3;
const AUTO_PERM_BAN_STRIKE_THRESHOLD = 5;

export class ReportService {
  async writeAuditLog(params: {
    actorType: ModerationActorType;
    actorId: string;
    targetGuestId: string;
    action: string;
    metadata?: Record<string, string | number | boolean | null>;
  }): Promise<void> {
    await ModerationLogModel.create({
      actorType: params.actorType,
      actorId: params.actorId,
      targetGuestId: params.targetGuestId,
      action: params.action,
      metadata: params.metadata || {},
    });
  }

  async blockUser(
    blockerId: string,
    blockedUserId: string,
    conversationId?: string
  ): Promise<{ blocked: boolean }> {
    if (blockerId === blockedUserId) {
      throw new AppError('You cannot block yourself', HTTP_STATUS.BAD_REQUEST, 'INVALID_BLOCK_TARGET');
    }

    await BlockModel.updateOne(
      { blockerId, blockedUserId },
      { $setOnInsert: { blockerId, blockedUserId } },
      { upsert: true }
    );
    await matchQueue.addBlock(blockerId, blockedUserId);

    if (conversationId && mongoose.isValidObjectId(conversationId)) {
      try {
        const conv = await ConversationModel.findById(conversationId);
        if (
          conv &&
          conv.status === 'active' &&
          conv.participants.includes(blockerId) &&
          conv.participants.includes(blockedUserId)
        ) {
          await chatService.endConversation(conversationId, blockerId, 'blocked');
        }
      } catch (err) {
        logger.warn({ err, conversationId }, 'Failed to close conversation after block');
      }
    }

    await this.writeAuditLog({
      actorType: 'user',
      actorId: blockerId,
      targetGuestId: blockedUserId,
      action: 'USER_BLOCKED',
      metadata: { conversationId: conversationId || null },
    });

    return { blocked: true };
  }

  async unblockUser(blockerId: string, blockedUserId: string): Promise<{ unblocked: boolean }> {
    await BlockModel.deleteOne({ blockerId, blockedUserId });
    await matchQueue.removeBlock(blockerId, blockedUserId);

    await this.writeAuditLog({
      actorType: 'user',
      actorId: blockerId,
      targetGuestId: blockedUserId,
      action: 'USER_UNBLOCKED',
    });

    return { unblocked: true };
  }

  async createReport(params: {
    reporterId: string;
    reportedUserId: string;
    conversationId: string;
    reason: ReportReason;
    details?: string;
  }) {
    if (params.reporterId === params.reportedUserId) {
      throw new AppError('You cannot report yourself', HTTP_STATUS.BAD_REQUEST, 'INVALID_REPORT_TARGET');
    }

    const conversation = await chatService.assertParticipant(params.conversationId, params.reporterId, false);
    if (!conversation.participants.includes(params.reportedUserId)) {
      throw new AppError('Reported user was not a participant in this conversation', HTTP_STATUS.BAD_REQUEST, 'REPORT_PARTICIPANT_MISMATCH');
    }

    const recentMessages = await MessageModel.find({ conversationId: conversation._id })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();

    const evidenceSnapshot = recentMessages.reverse().map((m) => ({
      senderId: m.senderId,
      content: m.content,
      createdAt: m.createdAt,
    }));

    const expiresAt = new Date(Date.now() + env.REPORT_RETENTION_DAYS * 24 * 60 * 60 * 1000);

    let report;
    try {
      report = await ReportModel.create({
        reporterId: params.reporterId,
        reportedUserId: params.reportedUserId,
        conversationId: conversation._id,
        reason: params.reason,
        details: params.details || '',
        evidenceSnapshot,
        status: 'open',
        expiresAt,
      });
    } catch (err) {
      if ((err as { code?: number }).code === 11000) {
        throw new AppError('You have already submitted a report for this conversation', HTTP_STATUS.CONFLICT, 'DUPLICATE_REPORT');
      }
      throw err;
    }

    await this.blockUser(params.reporterId, params.reportedUserId, params.conversationId);
    await this.writeAuditLog({
      actorType: 'user',
      actorId: params.reporterId,
      targetGuestId: params.reportedUserId,
      action: 'REPORT_SUBMITTED',
      metadata: { reportId: report._id.toString(), reason: params.reason, evidenceCount: evidenceSnapshot.length },
    });

    await this.evaluateAutomatedEnforcement(params.reportedUserId, params.reason);

    return {
      reportId: report._id.toString(),
      status: report.status,
      createdAt: report.createdAt.toISOString(),
    };
  }

  async getMyReports(guestId: string) {
    const reports = await ReportModel.find({ reporterId: guestId })
      .sort({ createdAt: -1 })
      .limit(30)
      .select('_id reason status createdAt reviewedAt')
      .lean();

    return reports.map((r) => ({
      id: r._id.toString(),
      reason: r.reason,
      status: r.status,
      createdAt: r.createdAt.toISOString(),
      reviewedAt: r.reviewedAt ? r.reviewedAt.toISOString() : null,
    }));
  }

  async recordAutomatedStrike(
    guestId: string,
    increment: number,
    categories: string[]
  ): Promise<{ banned: boolean }> {
    if (increment <= 0) return { banned: false };
    const user = await UserModel.findOneAndUpdate({ guestId }, { $inc: { strikeCount: increment } }, { new: true });
    if (!user) return { banned: false };

    await this.writeAuditLog({
      actorType: 'system',
      actorId: 'abuse-detector',
      targetGuestId: guestId,
      action: 'AUTO_ABUSE_STRIKE',
      metadata: { categories: categories.join(','), newStrikeCount: user.strikeCount },
    });

    if (categories.includes('underage_disclosure') || user.strikeCount >= AUTO_PERM_BAN_STRIKE_THRESHOLD) {
      await this.issueBan({
        targetGuestId: guestId,
        type: 'permanent',
        reason: `Automated safety enforcement: ${categories.join(', ')}`,
        actorType: 'system',
        actorId: 'abuse-detector',
      });
      return { banned: true };
    }

    if (user.strikeCount >= 3) {
      await this.issueBan({
        targetGuestId: guestId,
        type: 'temporary',
        durationHours: 24,
        reason: `Repeated Community Guidelines violations (${categories.join(', ')})`,
        actorType: 'system',
        actorId: 'abuse-detector',
      });
      return { banned: true };
    }

    return { banned: false };
  }

  async issueBan(params: {
    targetGuestId: string;
    type: 'temporary' | 'permanent';
    reason: string;
    durationHours?: number;
    actorType: ModerationActorType;
    actorId: string;
  }) {
    const targetUser = await UserModel.findOne({ guestId: params.targetGuestId });
    if (!targetUser) throw new AppError('Target user not found', HTTP_STATUS.NOT_FOUND, 'USER_NOT_FOUND');

    const expiresAt =
      params.type === 'temporary'
        ? new Date(Date.now() + (params.durationHours || 24) * 60 * 60 * 1000)
        : null;

    const ban = await BanModel.create({
      targetGuestId: targetUser.guestId,
      fingerprintHash: targetUser.fingerprintHash,
      type: params.type,
      reason: params.reason,
      issuedBy: params.actorId,
      active: true,
      expiresAt,
    });

    targetUser.status = params.type === 'permanent' ? 'banned' : 'suspended';
    await targetUser.save();

    await GuestSessionModel.updateMany(
      { guestId: targetUser.guestId, revokedAt: null },
      { $set: { revokedAt: new Date(), revokedReason: `moderation_${params.type}_ban` } }
    );
    await matchQueue.cancel(targetUser.guestId);

    const status = await matchQueue.getStatus(targetUser.guestId);
    if (status.status === 'matched' && status.conversationId) {
      try {
        await chatService.endConversation(status.conversationId, targetUser.guestId, 'moderation');
      } catch (err) {
        logger.warn({ err, targetGuestId: targetUser.guestId }, 'Could not terminate chat on ban');
      }
    }

    try {
      const io = getIO();
      io.to(`user:${targetUser.guestId}`).emit('error', {
        code: params.type === 'permanent' ? 'PERMANENT_BAN' : 'TEMPORARY_SUSPENSION',
        message: 'Your session has been suspended for Community Guidelines violations.',
      });
      io.in(`user:${targetUser.guestId}`).disconnectSockets(true);
    } catch {
      // Ignore if Socket.IO server is uninitialized in unit tests
    }

    await this.writeAuditLog({
      actorType: params.actorType,
      actorId: params.actorId,
      targetGuestId: targetUser.guestId,
      action: params.type === 'permanent' ? 'PERMANENT_BAN_ISSUED' : 'TEMP_SUSPENSION_ISSUED',
      metadata: {
        banId: ban._id.toString(),
        durationHours: params.type === 'temporary' ? params.durationHours || 24 : null,
      },
    });

    return {
      banId: ban._id.toString(),
      targetGuestId: ban.targetGuestId,
      type: ban.type,
      expiresAt: ban.expiresAt ? ban.expiresAt.toISOString() : null,
      active: ban.active,
    };
  }

  async submitAppeal(banId: string, fingerprintHash: string, message: string) {
    if (!mongoose.isValidObjectId(banId)) {
      throw new AppError('Invalid ban reference ID', HTTP_STATUS.BAD_REQUEST, 'INVALID_IDENTIFIER');
    }
    const ban = await BanModel.findOne({ _id: banId, fingerprintHash, active: true });
    if (!ban) throw new AppError('Active suspension or ban not found', HTTP_STATUS.NOT_FOUND, 'BAN_NOT_FOUND');
    if (ban.appeal.status !== 'none') {
      throw new AppError('An appeal has already been submitted for this action', HTTP_STATUS.CONFLICT, 'APPEAL_ALREADY_SUBMITTED');
    }

    ban.appeal = {
      status: 'submitted',
      message,
      submittedAt: new Date(),
      reviewedAt: null,
      reviewedBy: null,
      reviewerNote: null,
    };
    await ban.save();

    await this.writeAuditLog({
      actorType: 'user',
      actorId: ban.targetGuestId,
      targetGuestId: ban.targetGuestId,
      action: 'BAN_APPEAL_SUBMITTED',
      metadata: { banId: ban._id.toString() },
    });

    return {
      banId: ban._id.toString(),
      appealStatus: ban.appeal.status,
      submittedAt: ban.appeal.submittedAt?.toISOString(),
    };
  }

  private async evaluateAutomatedEnforcement(reportedUserId: string, latestReason: ReportReason): Promise<void> {
    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const recentUniqueReporters = await ReportModel.distinct('reporterId', {
      reportedUserId,
      createdAt: { $gte: since24h },
    });

    await UserModel.updateOne({ guestId: reportedUserId }, { $inc: { strikeCount: 1 } });

    if (latestReason === 'underage' && recentUniqueReporters.length >= 2) {
      await this.issueBan({
        targetGuestId: reportedUserId,
        type: 'permanent',
        reason: 'Multiple underage safety reports pending moderator review',
        actorType: 'system',
        actorId: 'safety-engine',
      });
      return;
    }

    if (recentUniqueReporters.length >= AUTO_TEMP_BAN_REPORT_THRESHOLD) {
      await this.issueBan({
        targetGuestId: reportedUserId,
        type: 'temporary',
        durationHours: 24,
        reason: 'Automated 24-hour suspension triggered by multiple independent user reports',
        actorType: 'system',
        actorId: 'safety-engine',
      });
    }
  }
}

export const reportService = new ReportService();