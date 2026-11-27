
/* eslint-disable @typescript-eslint/no-explicit-any */
 
/* eslint-disable @typescript-eslint/no-unused-vars */
 

import { ErrorRequestHandler } from 'express';
import { TErrorSources } from '../interface/error';
import { ZodError } from 'zod';
import handleZodError from '../errors/handleZodError';
import handleValidationError from '../errors/handleValidationError';
import handleCastError from '../errors/handleCastError';
import handleDuplicateError from '../errors/handleDuplicateError';
import AppError from '../errors/AppError';
import config from '../config';

const globalErrorHandler: ErrorRequestHandler = async (err, req, res, next) => {
  let statusCode = 500;
  let message = 'Something went wrong!';
  let data: any[] = [];
  let errorMessages: TErrorSources = [
    {
      path: '',
      message: 'Something went wrong',
    },
  ];

  try {
    if (err instanceof ZodError) {
      const simplifiedError = handleZodError(err);
      statusCode = 400;
      message = simplifiedError?.message;
      errorMessages = simplifiedError?.errorSources;
    } else if (err?.type === 'entity.too.large') {
      // body-parser: request body exceeded the configured size limit.
      statusCode = 413;
      message = 'Request payload too large';
      errorMessages = [{ path: '', message }];
    } else if (err?.type === 'entity.parse.failed' || (err instanceof SyntaxError && 'body' in (err as object))) {
      // body-parser: malformed JSON body.
      statusCode = 400;
      message = 'Malformed JSON in request body';
      errorMessages = [{ path: '', message }];
    } else if (err?.name === 'MulterError') {
      // multer: upload field/count/size problems are client errors, not server faults.
      statusCode = 400;
      message = err?.message || 'File upload error';
      errorMessages = [{ path: err?.field || '', message }];
    } else if (err?.name === 'ValidationError') {
      const simplifiedError = handleValidationError(err);
      statusCode = 400;
      message = simplifiedError?.message || 'Validation error';
      errorMessages = simplifiedError?.errorSources || [
        { path: '', message: 'Validation error' },
      ];
    } else if (err?.name === 'CastError') {
      const simplifiedError = handleCastError(err);
      statusCode = 400;
      message = simplifiedError?.message || 'Cast error';
      errorMessages = simplifiedError?.errorSources || [
        { path: '', message: 'Cast error' },
      ];
    } else if (err?.code === 11000) {
      const simplifiedError = handleDuplicateError(err);
      statusCode = 400;
      message =
        simplifiedError?.message ||
        `E11000 duplicate key error collection: ${err?.collection?.name} index: ${Object.keys(err?.keyPattern).join('_')} dup key: ${JSON.stringify(err?.keyValue)}`;
      errorMessages = simplifiedError?.errorSources || [
        { path: '', message: message },
      ];
    } else if (err instanceof AppError || (err && typeof (err as any).statusCode === 'number')) {
      statusCode = (err as any).statusCode;
      message = (err as any).message;
      data = (err as any).data || [];
      errorMessages = [
        {
          path: '',
          message: (err as any).message,
        },
      ];

      if (message === 'No Data Found') {
        return res.status(statusCode).json({
          success: false,
          statusCode,
          message: 'No Data Found',
          data: [],
        });
      }
    } else if (err instanceof URIError) {
      statusCode = 400;
      message = 'Malformed URL encoding';
      errorMessages = [{ path: '', message }];
    } else if (err instanceof Error) {
      if (/not found/i.test(err.message)) {
        statusCode = 404;
      }
      message = err.message;
      errorMessages = [
        {
          path: '',
          message: err?.message,
        },
      ];
    }
  } catch (error) {
    statusCode = 500;
    message = 'Internal Server Error';
  }

  const response: any = {
    success: false,
    message,
    errorMessages,
    ...(data && Object.keys(data).length > 0 && { data }),
  };

  if (config.NODE_ENV === 'development') {
    response.stack = err.stack;
  }

  return res.status(statusCode).json(response);
};
export default globalErrorHandler;