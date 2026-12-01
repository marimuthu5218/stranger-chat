import pino from 'pino';

const isProd = process.env.NODE_ENV === 'production';

let hasPinoPretty = false;
if (!isProd) {
  try {
    require.resolve('pino-pretty');
    hasPinoPretty = true;
  } catch {
    hasPinoPretty = false;
  }
}

export const logger = pino({
  level: process.env.LOG_LEVEL || (isProd ? 'info' : 'debug'),
  ...(hasPinoPretty
    ? {
        transport: {
          target: 'pino-pretty',
          options: {
            colorize: true,
            translateTime: 'SYS:standard',
            ignore: 'pid,hostname',
          },
        },
      }
    : {}),
});