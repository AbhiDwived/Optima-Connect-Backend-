import axios from 'axios';
import config from '../config';
import logger from './logger';

export const submitToIndexNow = async (urls: string[]) => {
  if (!urls || urls.length === 0) return;
  if (process.env.ALLOW_INDEXING !== "true") return; // search indexing switched off

  const domainUrl = config.domain_url || 'https://www.optimaconnect.in';
  let host = 'www.optimaconnect.in';
  try {
    host = new URL(domainUrl).hostname;
  } catch  {
    logger.error('IndexNow invalid domain_url configuration:', domainUrl);
  }

  if (['localhost', '127.0.0.1'].includes(host) || config.NODE_ENV !== 'production') {
    logger.info(`IndexNow submission skipped in development (${host}) for ${urls.length} URLs`);
    return;
  }

  const key = 'f83b1a29c4e74391abf4e7c102a83e09';
  const keyLocation = `${domainUrl.replace(/\/$/, '')}/${key}.txt`;

  try {
    const payload = {
      host,
      key,
      keyLocation,
      urlList: urls,
    };

    logger.info('Sending IndexNow payload:', JSON.stringify(payload, null, 2));

    const response = await axios.post('https://api.indexnow.org/indexnow', payload, {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
      },
    });

    logger.info(`IndexNow submission successful: ${response.status} for ${urls.length} URLs`);
  } catch (error: unknown) {
    const err = error as { response?: { status?: number; data?: unknown }; message?: string } | undefined;
    logger.error(
      'IndexNow submission failed:',
      err?.response?.status,
      err?.response?.data || err?.message
    );
  }
};
