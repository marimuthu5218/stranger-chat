import { isDatabaseHealthy } from '../../config/database.config';
import { isRedisHealthy, redisClient } from '../../config/redis.config';
import { HTTP_STATUS } from '../../shared/constants/http-status';
import { AppError } from '../../shared/errors/app-error';
import { getOnlineUserCount } from '../../sockets/presence.socket';
import { ConversationModel } from '../chat/conversation.model';
import { matchQueue } from '../matchmaking/match.queue';
import { BanModel } from '../reports/ban.model';
import { ModerationLogModel } from '../reports/moderation-log.model';
import { ReportModel, ReportStatus } from '../reports/report.model';
import { reportService } from '../reports/report.service';
import { UserModel } from '../users/user.model';

export class AdminService {
  async getDashboardStats() {
    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const [
      onlineUsers,
      textQueueSize,
      videoQueueSize,
      totalUsers,
      activeConversations,
      openReports,
      reportsLast24h,
      activeBans,
      pendingAppeals,
      mongoHealthy,
      redisHealthy,
    ] = await Promise.all([
      getOnlineUserCount(),
      matchQueue.getQueueSize('text'),
      matchQueue.getQueueSize('video'),
      UserModel.countDocuments({}),
      ConversationModel.countDocuments({ status: 'active' }),
      ReportModel.countDocuments({ status: { $in: ['open', 'under_review'] } }),
      ReportModel.countDocuments({ createdAt: { $gte: since24h } }),
      BanModel.countDocuments({ active: true, $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }] }),
      BanModel.countDocuments({ active: true, 'appeal.status': 'submitted' }),
      isDatabaseHealthy(),
      isRedisHealthy(),
    ]);

    return {
      metrics: {
        onlineUsers,
        waitingInQueue: textQueueSize + videoQueueSize,
        textQueueSize,
        videoQueueSize,
        totalUsers,
        activeConversations,
        openReports,
        reportsLast24h,
        activeBans,
        pendingAppeals,
      },
      systemHealth: {
        status: mongoHealthy && redisHealthy ? 'healthy' : 'degraded',
        mongodb: mongoHealthy ? 'up' : 'down',
        redis: redisHealthy ? 'up' : 'down',
        uptimeSeconds: Math.floor(process.uptime()),
      },
    };
  }

  async listReports(params: { status?: ReportStatus; page: number; limit: number }) {
    const filter: Record<string, unknown> = {};
    if (params.status) filter.status = params.status;
    const skip = (params.page - 1) * params.limit;

    const [items, total] = await Promise.all([
      ReportModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(params.limit).lean(),
      ReportModel.countDocuments(filter),
    ]);

    const reportedIds = Array.from(new Set(items.map((r) => r.reportedUserId)));
    const users = await UserModel.find({ guestId: { $in: reportedIds } })
      .select('guestId nickname status strikeCount')
      .lean();
    const userMap = new Map(users.map((u) => [u.guestId, u]));

    return {
      reports: items.map((r) => {
        const target = userMap.get(r.reportedUserId);
        return {
          id: r._id.toString(),
          reporterId: r.reporterId,
          reportedUserId: r.reportedUserId,
          reportedUserNickname: target?.nickname || 'Unknown',
          reportedUserStatus: target?.status || 'offline',
          reportedUserStrikes: target?.strikeCount || 0,
          conversationId: r.conversationId.toString(),
          reason: r.reason,
          details: r.details,
          status: r.status,
          evidenceSnapshot: r.evidenceSnapshot,
          reviewedBy: r.reviewedBy,
          reviewedAt: r.reviewedAt ? r.reviewedAt.toISOString() : null,
          resolutionNote: r.resolutionNote,
          createdAt: r.createdAt.toISOString(),
        };
      }),
      pagination: { page: params.page, limit: params.limit, total, totalPages: Math.max(1, Math.ceil(total / params.limit)) },
    };
  }

  async reviewReport(
    reportId: string,
    adminGuestId: string,
    adminRole: 'moderator' | 'admin',
    input: {
      status: 'under_review' | 'resolved_actioned' | 'dismissed';
      resolutionNote: string;
      enforcementAction: 'none' | 'temporary_ban' | 'permanent_ban';
      banDurationHours: number;
    }
  ) {
    const report = await ReportModel.findById(reportId);
    if (!report) throw new AppError('Report not found', HTTP_STATUS.NOT_FOUND, 'REPORT_NOT_FOUND');

    report.status = input.status;
    report.reviewedBy = adminGuestId;
    report.reviewedAt = new Date();
    report.resolutionNote = input.resolutionNote || null;
    await report.save();

    let banResult = null;
    if (input.enforcementAction === 'temporary_ban' || input.enforcementAction === 'permanent_ban') {
      banResult = await reportService.issueBan({
        targetGuestId: report.reportedUserId,
        type: input.enforcementAction === 'permanent_ban' ? 'permanent' : 'temporary',
        durationHours: input.banDurationHours,
        reason: input.resolutionNote || `Moderator action on report (${report.reason})`,
        actorType: adminRole,
        actorId: adminGuestId,
      });
    }

    await reportService.writeAuditLog({
      actorType: adminRole,
      actorId: adminGuestId,
      targetGuestId: report.reportedUserId,
      action: 'REPORT_REVIEWED',
      metadata: { reportId: report._id.toString(), newStatus: input.status, enforcementAction: input.enforcementAction },
    });

    return { reportId: report._id.toString(), status: report.status, ban: banResult };
  }

  async banUser(
    targetGuestId: string,
    adminGuestId: string,
    adminRole: 'moderator' | 'admin',
    input: { type: 'temporary' | 'permanent'; reason: string; durationHours: number }
  ) {
    return reportService.issueBan({
      targetGuestId,
      type: input.type,
      reason: input.reason,
      durationHours: input.durationHours,
      actorType: adminRole,
      actorId: adminGuestId,
    });
  }

  async listBans(page: number, limit: number) {
    const skip = (page - 1) * limit;
    const [bans, total] = await Promise.all([
      BanModel.find({}).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      BanModel.countDocuments({}),
    ]);

    return {
      bans: bans.map((b) => ({
        id: b._id.toString(),
        targetGuestId: b.targetGuestId,
        type: b.type,
        reason: b.reason,
        issuedBy: b.issuedBy,
        active: b.active,
        expiresAt: b.expiresAt ? b.expiresAt.toISOString() : null,
        appeal: b.appeal,
        createdAt: b.createdAt.toISOString(),
      })),
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async reviewAppeal(
    banId: string,
    adminGuestId: string,
    adminRole: 'moderator' | 'admin',
    input: { decision: 'approved' | 'rejected'; reviewerNote: string }
  ) {
    const ban = await BanModel.findById(banId);
    if (!ban) throw new AppError('Ban record not found', HTTP_STATUS.NOT_FOUND, 'BAN_NOT_FOUND');

    ban.appeal.status = input.decision;
    ban.appeal.reviewedAt = new Date();
    ban.appeal.reviewedBy = adminGuestId;
    ban.appeal.reviewerNote = input.reviewerNote;

    if (input.decision === 'approved') {
      ban.active = false;
      await UserModel.updateOne({ guestId: ban.targetGuestId }, { $set: { status: 'offline' } });
    }
    await ban.save();

    await reportService.writeAuditLog({
      actorType: adminRole,
      actorId: adminGuestId,
      targetGuestId: ban.targetGuestId,
      action: input.decision === 'approved' ? 'BAN_APPEAL_APPROVED' : 'BAN_APPEAL_REJECTED',
      metadata: { banId: ban._id.toString() },
    });

    return { banId: ban._id.toString(), active: ban.active, appealStatus: ban.appeal.status };
  }

  async getAuditLogs(page: number, limit: number) {
    const skip = (page - 1) * limit;
    const [logs, total] = await Promise.all([
      ModerationLogModel.find({}).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      ModerationLogModel.countDocuments({}),
    ]);

    return {
      logs: logs.map((l) => ({
        id: l._id.toString(),
        actorType: l.actorType,
        actorId: l.actorId,
        targetGuestId: l.targetGuestId,
        action: l.action,
        metadata: l.metadata,
        createdAt: l.createdAt.toISOString(),
      })),
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }
}

export const adminService = new AdminService();