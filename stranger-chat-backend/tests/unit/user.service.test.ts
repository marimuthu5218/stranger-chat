import { userService } from '../../src/modules/users/user.service';
import { UserModel } from '../../src/modules/users/user.model';

describe('UserService Profile Management', () => {
  it('deduplicates interests and merges partial privacy settings', async () => {
    const saveMock = jest.fn().mockResolvedValue(undefined);
    jest.spyOn(UserModel, 'findOne').mockResolvedValue({
      guestId: 'gst_profile_test',
      nickname: 'OldName',
      avatarSeed: 'seed1',
      interests: ['coding'],
      language: 'en',
      privacySettings: { allowVideoCalls: true, showTypingIndicator: true, soundNotifications: true },
      role: 'guest',
      guidelinesVersion: '1.0',
      lastSeen: new Date(),
      createdAt: new Date(),
      save: saveMock,
    } as never);

    const updated = await userService.updateMe('gst_profile_test', {
      nickname: 'NovaTraveler',
      interests: ['music', 'music', 'science'],
      privacySettings: { showTypingIndicator: false },
    });

    expect(saveMock).toHaveBeenCalled();
    expect(updated.nickname).toBe('NovaTraveler');
    expect(updated.interests).toEqual(['music', 'science']);
    expect(updated.privacySettings).toEqual({
      allowVideoCalls: true,
      showTypingIndicator: false,
      soundNotifications: true,
    });
  });
});