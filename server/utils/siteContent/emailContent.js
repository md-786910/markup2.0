const SitePage = require('../../models/SitePage');
const { logger } = require('../logger');
const { PAGES, resolvePage } = require('.');

/**
 * Texts of an email (content/emails.json) with the changes made in the admin
 * panel. Falls back to the original: an email must never fail over its wording.
 */
async function emailContent(key) {
  const page = PAGES.get(key);
  try {
    return resolvePage(page, await SitePage.findOne({ key }).select('content').lean()).content;
  } catch (err) {
    logger.warn({ err, key }, 'Edited email texts unavailable; using the original');
    return page.content;
  }
}

module.exports = { emailContent };
