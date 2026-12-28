
import {
    Injectable,
    BadGatewayException,
    ServiceUnavailableException,
} from '@nestjs/common';

import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';

import {
    createHmac,
    timingSafeEqual,
} from 'node:crypto';

interface PaystackApiResponse<T> {
    status: boolean;
    message?: string;
    data: T;
}

interface PaystackInitializeResponse {
    authorization_url: string;
    access_code: string;
    reference: string;
}

interface PaystackVerifyResponse {
    status: string;
    reference: string;
    amount: number;
    currency: string;
}

@Injectable()
export class PaystackProvider {
    private readonly baseUrl: string;
    private readonly secretKey: string;

    constructor(
        private readonly httpService: HttpService,
        private readonly configService: ConfigService,
    ) {
        this.baseUrl = this.configService
            .getOrThrow<string>('PAYSTACK_BASE_URL')
            .replace(/\/+$/, '');

        this.secretKey =
            this.configService.getOrThrow<string>(
                'PAYSTACK_SECRET_KEY',
            );
    }

    async initializePayment(data: {
        email: string;
        amount: number;
        reference: string;
        callbackUrl?: string;
    }): Promise<PaystackInitializeResponse> {
        try {
            const response = await firstValueFrom(
                this.httpService.post<
                    PaystackApiResponse<PaystackInitializeResponse>
                >(
                    `${this.baseUrl}/transaction/initialize`,
                    {
                        email: data.email,
                        amount: data.amount,
                        reference: data.reference,
                        ...(data.callbackUrl
                            ? { callback_url: data.callbackUrl }
                            : {}),
                    },
                    {
                        headers: {
                            Authorization: `Bearer ${this.secretKey}`,
                            'Content-Type': 'application/json',
                        },
                        timeout: 15000,
                    },
                ),
            );

            if (
                !response.data.status ||
                !response.data.data?.authorization_url ||
                !response.data.data?.reference
            ) {
                throw new BadGatewayException(
                    'Paystack returned an invalid initialization response',
                );
            }

            return response.data.data;
        } catch (error) {
            if (error instanceof BadGatewayException) {
                throw error;
            }

            throw new ServiceUnavailableException(
                'Unable to initialize payment with Paystack. Please try again.',
            );
        }
    }

    async verifyPayment(
        reference: string,
    ): Promise<PaystackVerifyResponse> {
        try {
            const response = await firstValueFrom(
                this.httpService.get<
                    PaystackApiResponse<PaystackVerifyResponse>
                >(
                    `${this.baseUrl}/transaction/verify/${encodeURIComponent(reference)}`,
                    {
                        headers: {
                            Authorization: `Bearer ${this.secretKey}`,
                        },
                        timeout: 15000,
                    },
                ),
            );

            if (
                !response.data.status ||
                !response.data.data?.reference
            ) {
                throw new BadGatewayException(
                    'Paystack returned an invalid verification response',
                );
            }

            return response.data.data;
        } catch (error) {
            if (error instanceof BadGatewayException) {
                throw error;
            }

            throw new ServiceUnavailableException(
                'Unable to verify payment with Paystack. Please try again.',
            );
        }
    }

    verifyWebhookSignature(
        rawBody: Buffer,
        signature: string,
    ): boolean {
        if (
            !signature ||
            !/^[a-f0-9]{128}$/i.test(signature)
        ) {
            return false;
        }

        const expectedSignature = createHmac(
            'sha512',
            this.secretKey,
        )
            .update(rawBody)
            .digest();

        const receivedSignature = Buffer.from(
            signature,
            'hex',
        );

        return (
            receivedSignature.length === expectedSignature.length &&
            timingSafeEqual(
                receivedSignature,
                expectedSignature,
            )
        );
    }
}
