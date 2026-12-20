declare module "paynow" {
  export interface InitResponse {
    success: boolean;
    error?: string;
    pollUrl?: string;
    instructions?: string;
    redirectUrl?: string;
    paynowReference?: string;
    status?: string;
    isInnbucks?: boolean;
    innbucks_info?: Array<{
      authorizationcode?: string;
      deep_link_url?: string;
      qr_code?: string;
      expires_at?: string;
    }>;
  }

  export interface StatusResponse {
    status?: string;
    amount?: string;
    paynowReference?: string;
    reference?: string;
    error?: string;
  }

  export class Payment {
    constructor(reference: string, email: string);
    add(name: string, amount: number, quantity?: number): Payment;
  }

  export class Paynow {
    constructor(
      integrationId: string,
      integrationKey: string,
      resultUrl: string,
      returnUrl: string,
    );
    send(payment: Payment): Promise<InitResponse | undefined>;
    sendMobile(
      payment: Payment,
      phone: string,
      method: "ecocash" | "innbucks",
    ): Promise<InitResponse | undefined>;
    pollTransaction(pollUrl: string): Promise<StatusResponse | undefined>;
  }
}
