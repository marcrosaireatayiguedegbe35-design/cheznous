import { Body, Controller, Get, Param, Patch, Post, Req } from '@nestjs/common';
import { z } from 'zod';
import { Auth } from '../core/auth';
import { parse } from '../core/util';
import { StayService } from './stay.service';

@Controller()
export class StayController {
  constructor(private readonly stay: StayService) {}

  /** Le visiteur demande à réserver (aucun paiement). */
  @Post('listings/:id/stay-requests') @Auth() create(
    @Req() r: any,
    @Param('id') id: string,
    @Body() b: unknown,
  ) {
    return this.stay.create(r.user, id, b);
  }

  @Get('me/stay-requests') @Auth() mine(@Req() r: any) {
    return this.stay.mine(r.user);
  }

  /** L'hôte accepte ou refuse ; le visiteur peut annuler. */
  @Patch('stay-requests/:id') @Auth() respond(
    @Req() r: any,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const b = parse(
      z.object({
        action: z.enum(['accept', 'decline', 'cancel']),
        reason: z.string().max(300).optional(),
      }),
      body,
    );
    return this.stay.respond(r.user, id, b.action, b.reason);
  }
}
