import { connectDatabase, disconnectDatabase } from '../config/database.config';
import { UserModel } from '../modules/users/user.model';

async function run(): Promise<void> {
  const guestId = process.argv[2];
  const targetRole = (process.argv[3] as 'admin' | 'moderator') || 'admin';

  if (!guestId || !['admin', 'moderator'].includes(targetRole)) {
    console.error('Usage: npx tsx src/scripts/promote-admin.ts <guestId> [admin|moderator]');
    process.exit(1);
  }

  await connectDatabase();
  const updated = await UserModel.findOneAndUpdate({ guestId }, { $set: { role: targetRole } }, { new: true });

  if (!updated) {
    console.error(`No user found with guestId=${guestId}`);
    await disconnectDatabase();
    process.exit(1);
  }

  console.log(`Promoted ${updated.guestId} (${updated.nickname}) to role=${updated.role}`);
  await disconnectDatabase();
}

void run();