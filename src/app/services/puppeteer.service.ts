import puppeteer, { Browser, LaunchOptions, Page } from 'puppeteer-core';
import fs from 'fs';
import path from 'path';
import logger from '../utils/logger';

const getSystemChromePath = (): string | undefined => {
  const candidates = [
    process.env.PUPPETEER_EXECUTABLE_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium-browser',
    '/usr/bin/chromium',
    '/nix/var/nix/profiles/default/bin/chromium',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    process.env.LOCALAPPDATA
      ? path.join(process.env.LOCALAPPDATA, 'Google', 'Chrome', 'Application', 'chrome.exe')
      : undefined,
  ].filter(Boolean) as string[];

  try {
    const { execSync } = require('child_process');
    const dynamicPath = execSync('which chromium 2>/dev/null || which google-chrome 2>/dev/null || which chromium-browser 2>/dev/null')
      .toString()
      .trim();
    if (dynamicPath && fs.existsSync(dynamicPath)) {
      candidates.unshift(dynamicPath);
    }
  } catch {
    // Ignore execSync errors in environments without shell
  }

  return candidates.find((chromePath) => fs.existsSync(chromePath));
};

const buildLaunchOptions = (): LaunchOptions[] => {
  const base: LaunchOptions = {
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
    ],
  };

  const options: LaunchOptions[] = [];
  const systemChrome = getSystemChromePath();

  if (systemChrome) {
    options.push({ ...base, executablePath: systemChrome });
  }

  options.push({ ...base, channel: 'chrome' });

  return options;
};

class PuppeteerService {
  private static instance: PuppeteerService;
  private browser: Browser | null = null;
  private launchPromise: Promise<Browser> | null = null;

  private constructor() {}

  public static getInstance(): PuppeteerService {
    if (!PuppeteerService.instance) {
      PuppeteerService.instance = new PuppeteerService();
    }
    return PuppeteerService.instance;
  }

  public async getBrowser(): Promise<Browser> {

    if (this.browser?.connected) {
      return this.browser;
    }

    if (this.launchPromise) {
      return this.launchPromise;
    }

    this.launchPromise = (async () => {
      try {
        logger.info('🚀 Launching new Puppeteer browser instance...');
        let browser: Browser | null = null;
        let lastError: unknown;

        for (const launchOptions of buildLaunchOptions()) {
          try {
            browser = await puppeteer.launch(launchOptions);
            break;
          } catch (error) {
            lastError = error;
          }
        }

        if (!browser) {
          throw lastError;
        }

        this.browser = browser;

        browser.on('disconnected', () => {
          logger.info('⚠️ Puppeteer browser disconnected. Clearing instance.');
          this.browser = null;
          this.launchPromise = null;
        });

        logger.info('✅ Puppeteer browser launched successfully');
        return browser;
      } catch (error) {
        logger.error('❌ Failed to launch Puppeteer browser:', error);
        this.browser = null;
        this.launchPromise = null;
        throw error;
      }
    })();

    return this.launchPromise;
  }

  public async createPage(): Promise<Page> {
    const browser = await this.getBrowser();
    return browser.newPage();
  }

  public async closeBrowser(): Promise<void> {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
  }
}

export default PuppeteerService.getInstance();
