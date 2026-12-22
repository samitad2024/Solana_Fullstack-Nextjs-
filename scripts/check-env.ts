import { env } from '../src/env';

console.log(
  `Environment validated successfully for ${env.APP_NAME} (${env.NODE_ENV}, TZ=${env.TZ}).`,
);

