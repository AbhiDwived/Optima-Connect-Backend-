import { NextFunction, Request, Response } from 'express';
import httpStatus from 'http-status';
import axios from 'axios';
import config from '../config';
import AppError from '../errors/AppError';
import logger from '../utils/logger';

let warnedDisabled = false;

const verifyCaptcha = () => {
  return async (req: Request, res: Response, next: NextFunction) => {
    const secret = config.recaptcha_secret_key;

    if (!secret) {
      if (!warnedDisabled) {
        logger.warn('⚠️  RECAPTCHA_SECRET_KEY is not set — CAPTCHA verification is disabled.');
        warnedDisabled = true;
      }
      return next();
    }

    const token = req.body?.captchaToken;
    if (!token) {
      return next(new AppError(httpStatus.BAD_REQUEST, 'CAPTCHA verification is required'));
    }

    try {
      const { data } = await axios.post(
        'https://www.google.com/recaptcha/api/siteverify',
        null,
        { params: { secret, response: token } },
      );

      if (!data?.success) {
        return next(new AppError(httpStatus.BAD_REQUEST, 'CAPTCHA verification failed'));
      }

      next();
    } catch  {
      next(new AppError(httpStatus.INTERNAL_SERVER_ERROR, 'CAPTCHA verification could not be completed'));
    }
  };
};

export default verifyCaptcha;
