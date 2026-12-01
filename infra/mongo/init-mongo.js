const appDb = db.getSiblingDB('strangerchat');
appDb.createUser({
  user: process.env.MONGO_APP_USER,
  pwd: process.env.MONGO_APP_PASSWORD,
  roles: [{ role: 'readWrite', db: 'strangerchat' }],
});