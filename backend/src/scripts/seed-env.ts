// Imported before anything else by the seed script: a one-off script must not start the cron jobs.
process.env.SCHEDULER_ENABLED = 'false'
