import axios from 'axios';
import fs from 'fs';
import path from 'path';
import config from '../config';

const logFile = path.join(process.cwd(), 'logs', 'whatsapp.log');

const writeLog = (msg: string) => {
  const line = `[${new Date().toISOString()}] ${msg}\n`;
  process.stdout.write(line);
  try {
    fs.mkdirSync(path.dirname(logFile), { recursive: true });
    fs.appendFileSync(logFile, line);
  } catch {
    // best-effort file log; already written to stdout above
  }
};

const formatMsisdn = (phone: string): string => {
  let digits = phone.replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) return digits;
  if (digits.startsWith('0') && digits.length === 11) {
    digits = digits.slice(1);
  }
  if (digits.startsWith('91') && digits.length === 12) return `+${digits}`;
  if (digits.length === 10) return `+91${digits}`;
  return `+${digits}`;
};

type SendWhatsAppTemplateParams = {
  to: string;
  templateName: string;
  bodyParams: string[];

  imageUrl?: string;
  buttonParams?: string[];
  campaignName?: string;
};

export const sendWhatsAppTemplate = async ({
  to,
  templateName,
  bodyParams,
  imageUrl,
  buttonParams,
  campaignName,
}: SendWhatsAppTemplateParams): Promise<unknown> => {
  const { base_url, api_key, from_number } = config.whatsapp;

  if (!base_url) {
    writeLog('❌ WHATSAPP_BASE_URL is not set in config');
    throw new Error('WHATSAPP_BASE_URL is not configured');
  }

  const recipient = formatMsisdn(to);
  const url = `${base_url.replace(/\/$/, '')}/v1/whatsapp`;

  const components: Record<string, unknown> = {
    body: { params: bodyParams },
  };
  if (imageUrl) {
    components.header = { type: 'image', image: { link: imageUrl } };
  }

  if (buttonParams && buttonParams.length > 0) {
    components.buttons = { params: buttonParams };
  }

  const payload = {
    from: from_number,
    campaignName: campaignName || `optima-connect-${templateName}`,
    to: recipient,
    templateName,
    components,
    type: 'template',
  };

  writeLog('========== WHATSAPP DEBUG ==========');
  writeLog(`📱 To          : ${recipient}`);
  writeLog(`📄 Template    : ${templateName}`);
  writeLog(`🖼️ Image       : ${imageUrl || '(none)'}`);
  writeLog(`🔘 Buttons     : ${buttonParams && buttonParams.length > 0 ? JSON.stringify(buttonParams) : '(none)'}`);
  writeLog('=====================================');

  try {
    const response = await axios.post(url, payload, {
      timeout: 10000,
      headers: {
        apikey: api_key,
        'Content-Type': 'application/json',
      },
    });

    const result = JSON.stringify(response.data);
    writeLog(`📡 WhatsApp API Response Status : ${response.status}`);
    writeLog(`📡 WhatsApp API Response Body   : ${result}`);

    if (response.data?.error) {
      writeLog(`❌ WHATSAPP SEND FAILED — ${result}`);
      throw new Error(`WhatsApp API returned an error: ${JSON.stringify(response.data.error)}`);
    }

    writeLog(`✅ WHATSAPP SENT SUCCESSFULLY — ${result}`);
    return response.data;
  } catch (error: unknown) {
    if (axios.isAxiosError(error)) {
      const errorMsg = error.response
        ? `Status: ${error.response.status}, Data: ${JSON.stringify(error.response.data)}`
        : error.message;
      writeLog(`❌ WHATSAPP API CALL ERROR (Axios): ${errorMsg}`);
    } else {
      writeLog(`❌ WHATSAPP API CALL ERROR: ${(error as Error).message}`);
    }
    throw error;
  }
};
