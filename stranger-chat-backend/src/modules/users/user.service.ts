import { HTTP_STATUS } from '../../shared/constants/http-status';
import { AppError } from '../../shared/errors/app-error';
import { GuestPublicProfile } from '../auth/auth.types';
import { toPublicProfile } from '../auth/auth.service';
import { BlockModel } from './block.model';
import { UserModel } from './user.model';
import { UpdateProfileInput } from './user.validation';

export class UserService {
  async getMe(guestId: string): Promise<GuestPublicProfile> {
    const user = await UserModel.findOne({ guestId });
    if (!user) {
      throw new AppError('Guest profile not found', HTTP_STATUS.NOT_FOUND, 'USER_NOT_FOUND');
    }
    return toPublicProfile(user);
  }

  async updateMe(guestId: string, input: UpdateProfileInput): Promise<GuestPublicProfile> {
    const user = await UserModel.findOne({ guestId });
    if (!user) {
      throw new AppError('Guest profile not found', HTTP_STATUS.NOT_FOUND, 'USER_NOT_FOUND');
    }

    if (input.nickname !== undefined) user.nickname = input.nickname;
    if (input.avatarSeed !== undefined) user.avatarSeed = input.avatarSeed;
    if (input.interests !== undefined) {
      user.interests = Array.from(new Set(input.interests)).slice(0, 10);
    }
    if (input.language !== undefined) user.language = input.language;
    if (input.privacySettings !== undefined) {
      user.privacySettings = {
        allowVideoCalls: input.privacySettings.allowVideoCalls ?? user.privacySettings.allowVideoCalls,
        showTypingIndicator: input.privacySettings.showTypingIndicator ?? user.privacySettings.showTypingIndicator,
        soundNotifications: input.privacySettings.soundNotifications ?? user.privacySettings.soundNotifications,
      };
    }

    user.lastSeen = new Date();
    await user.save();
    return toPublicProfile(user);
  }

  async getBlockedUsers(guestId: string): Promise<Array<{ blockedUserId: string; createdAt: string }>> {
    const blocks = await BlockModel.find({ blockerId: guestId }).sort({ createdAt: -1 }).lean();
    return blocks.map((b) => ({
      blockedUserId: b.blockedUserId,
      createdAt: b.createdAt.toISOString(),
    }));
  }
}

export const userService = new UserService();