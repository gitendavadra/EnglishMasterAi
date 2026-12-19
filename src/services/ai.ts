/**
 * Centralized Gemini AI client service.
 *
 * IMPORTANT ARCHITECTURE NOTE:
 * All AI requests go through this single module and call the Express backend
 * proxy (`/api/ai/*`). API keys are NEVER hardcoded or exposed in the browser
 * bundle. In production, every AI request must be proxied through an
 * authenticated backend server with rate limiting and quota controls.
 */

export const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';

export class AIServiceError extends Error {
  public readonly status: number;
  public readonly retryable: boolean;

  constructor(message: string, status = 500, retryable = false) {
    super(message);
    this.name = 'AIServiceError';
    this.status = status;
    this.retryable = retryable;
  }
}

export interface AIHealthStatus {
  available: boolean;
  model: string;
}

async function parseErrorResponse(response: Response): Promise<AIServiceError> {
  let message = 'The AI service could not complete your request.';
  try {
    const body = (await response.json()) as { error?: string };
    if (body && typeof body.error === 'string' && body.error.trim()) {
      message = body.error;
    }
  } catch {
    // Keep generic friendly message if response body is not JSON
  }

  const retryable = response.status === 429 || response.status >= 500;
  return new AIServiceError(message, response.status, retryable);
}

export async function postToAIProxy<TRequest extends object, TResponse>(
  endpoint: string,
  payload: TRequest
): Promise<TResponse> {
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new AIServiceError(
      'Unable to reach the server. Check your connection and try again.',
      0,
      true
    );
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  return (await response.json()) as TResponse;
}

export const aiService = {
  model: DEFAULT_GEMINI_MODEL,

  async checkHealth(): Promise<AIHealthStatus> {
    try {
      const response = await fetch('/api/health');
      if (!response.ok) {
        return { available: false, model: DEFAULT_GEMINI_MODEL };
      }
      const data = (await response.json()) as {
        geminiConfigured?: boolean;
        model?: string;
      };
      return {
        available: Boolean(data.geminiConfigured),
        model: data.model || DEFAULT_GEMINI_MODEL,
      };
    } catch {
      return { available: false, model: DEFAULT_GEMINI_MODEL };
    }
  },
};
