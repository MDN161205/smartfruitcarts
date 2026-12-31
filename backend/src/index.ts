import cron from 'node-cron';
import {createApp} from './app.js';
import {env} from './config/env.js';
import {runEveningFlashDrop} from './services/flashClearance.js';

const app = createApp();

// Schedule the 7:30 PM Evening Flash Clearance job (default: "30 19 * * *" Asia/Kolkata)
if (cron.validate(env.FLASH_CRON_SCHEDULE)) {
  cron.schedule(
    env.FLASH_CRON_SCHEDULE,
    async () => {
      try {
        const summary = await runEveningFlashDrop();
        console.log('[cron:flash-drop] Executed:', summary);
      } catch (err) {
        console.error('[cron:flash-drop] Failed:', err);
      }
    },
    {timezone: env.FLASH_CRON_TIMEZONE},
  );
  console.log(
    `Scheduled evening flash clearance (${env.FLASH_CRON_SCHEDULE} ${env.FLASH_CRON_TIMEZONE})`,
  );
} else {
  console.warn(`Invalid FLASH_CRON_SCHEDULE "${env.FLASH_CRON_SCHEDULE}" — cron disabled.`);
}

app.listen(env.PORT, '0.0.0.0', () => {
  console.log(`SmartCart API listening on http://0.0.0.0:${env.PORT} (${env.NODE_ENV})`);
});
