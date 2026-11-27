
// /* eslint-disable @typescript-eslint/no-explicit-any */

class AppError extends Error {
  public statusCode: number;
  public isOperational: boolean;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public data: any;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  constructor(statusCode: number, message: string, data: any = [], stack = '') {
    super(message);
    Object.setPrototypeOf(this, new.target.prototype);
    this.statusCode = statusCode;
    this.isOperational = true; 
    this.data = data;

    if (stack) {
      this.stack = stack;
    } else {
      Error.captureStackTrace(this, this.constructor);
    }
  }
}

export default AppError;
