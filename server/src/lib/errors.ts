import { FREE_MONTHLY_LIMIT } from './constants.js';

/**
 * Error with a safe message and the HTTP status the client should receive.
 */
export class AppError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'AppError';
    this.status = status;
  }
}

export class UsageLimitError extends AppError {
  constructor() {
    super(
      403,
      `Free plan limit reached (${FREE_MONTHLY_LIMIT}/month). Upgrade to Pro for unlimited.`
    );
    this.name = 'UsageLimitError';
  }
}

export class InvalidFileTypeError extends AppError {
  constructor() {
    super(400, 'Only PDF and DOCX files are allowed.');
    this.name = 'InvalidFileTypeError';
  }
}

export class AiProviderError extends AppError {
  constructor(
    message = 'The AI service is unavailable right now. Please try again.'
  ) {
    super(502, message);
    this.name = 'AiProviderError';
  }
}
