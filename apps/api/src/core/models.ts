import { Model, Schema, model, models } from 'mongoose';

/** Schémas non inférés : évite une explosion de types à la compilation. */
const S = (definition: any, options?: any): Schema<any> => new Schema<any>(definition, options);

const def = (name: string, schema: Schema<any>): Model<any> =>
  (models[name] as Model<any>) ?? model<any>(name, schema);

const point = { type: { type: String, enum: ['Point'], default: 'Point' }, coordinates: [Number] };

export const User = def(
  'User',
  S(
    {
      phone: { type: String, unique: true, required: true },
      email: { type: String, lowercase: true, trim: true },
      emailVerifiedAt: Date,
      name: String,
      passwordHash: String,
      status: {
        type: String,
        enum: ['pending', 'active', 'suspended', 'banned'],
        default: 'pending',
      },
      suspendedUntil: Date,
      phoneVerifiedAt: Date,
      termsVersion: String,
      termsAcceptedAt: Date,
      staffRole: {
        type: String,
        enum: ['super_admin', 'moderator', 'support', 'finance', 'content_editor'],
      },
      profile: {
        kind: { type: String, enum: ['individual', 'intermediary', 'agency', 'host'] },
        displayName: String,
        slug: { type: String, index: { unique: true, sparse: true } },
      },
      // R10 : aucune copie de pièce, uniquement les données minimales
      identity: {
        requestedAt: Date,
        verifiedAt: Date,
        docType: String,
        last4: String,
        verifiedBy: Schema.Types.ObjectId,
      },
      prefs: { email: { type: Boolean, default: true }, sms: { type: Boolean, default: true } },
      failedLogins: { type: Number, default: 0 },
      lockedUntil: Date,
      deletedAt: Date,
    },
    { timestamps: true },
  ),
);

export const Session = def(
  'Session',
  S(
    {
      tokenHash: { type: String, unique: true },
      userId: Schema.Types.ObjectId,
      ip: String,
      ua: String,
      expiresAt: { type: Date, index: { expires: 0 } },
    },
    { timestamps: true },
  ),
);

export const Otp = def(
  'Otp',
  S({
    phone: { type: String, index: true },
    purpose: String,
    codeHash: String,
    expiresAt: { type: Date, index: { expires: 0 } },
    attempts: { type: Number, default: 0 },
  }),
);

export const Neighborhood = def(
  'Neighborhood',
  S({
    city: String,
    citySlug: String,
    cityCode: String,
    name: String,
    slug: { type: String, unique: true },
    aliases: [String],
    center: { ...point },
    description: String,
    custom: Boolean, // zone saisie par un annonceur (non issue du référentiel)
  }),
);
Neighborhood.schema.index({ center: '2dsphere' });

export const Listing = def(
  'Listing',
  S(
    {
      ref: { type: String, unique: true },
      ownerId: { type: Schema.Types.ObjectId, index: true },
      organizationId: Schema.Types.ObjectId,
      ownerKind: String,
      verificationLevel: { type: Number, default: 1 },
      category: String,
      propertyType: String,
      title: String,
      description: String,
      price: Number,
      currency: { type: String, default: 'XOF' },
      period: { type: String, default: 'month' },
      advanceMonths: Number,
      fees: Schema.Types.Mixed,
      neighborhoodSlug: { type: String, index: true },
      city: String,
      citySlug: String,
      landmark: String,
      exactLocation: point, // PRIVÉ : jamais sérialisé publiquement
      publicLocation: point,
      revealAddress: { type: Boolean, default: false },
      address: String,
      mapsUrl: String, // PRIVÉ : lien Google Maps de l'annonceur, révélé au clic (jamais dans publicView)
      revealLocation: { type: Boolean, default: true },
      availableFrom: Date,
      status: {
        type: String,
        enum: [
          'draft',
          'pending_review',
          'published',
          'paused',
          'expired',
          'hidden',
          'rented',
          'rejected',
          'removed',
        ],
        default: 'draft',
        index: true,
      },
      attributes: Schema.Types.Mixed,
      coliving: Schema.Types.Mixed,
      stay: Schema.Types.Mixed,
      photos: [{ url: String, thumbUrl: String, hash: String, publicId: String, order: Number }],
      rejectedReason: String,
      publishedAt: Date,
      lastConfirmedAt: Date,
      expiresAt: Date,
      remindersSent: [Number],
      openReports: { type: Number, default: 0 },
      counters: {
        views: { type: Number, default: 0 },
        contacts: { type: Number, default: 0 },
        favorites: { type: Number, default: 0 },
      },
      history: [{ from: String, to: String, actor: String, reason: String, at: Date }],
    },
    { timestamps: true },
  ),
);
Listing.schema.index({ publicLocation: '2dsphere' });
Listing.schema.index({ title: 'text', description: 'text' }, { default_language: 'french' });

export const Lead = def(
  'Lead',
  S({
    listingId: { type: Schema.Types.ObjectId, index: true },
    channel: { type: String, enum: ['whatsapp', 'phone', 'visit', 'stay', 'map'] },
    userId: Schema.Types.ObjectId,
    anonId: String,
    source: { type: String, default: 'site' },
    followupSentAt: Date,
    followupAnswer: String,
    createdAt: { type: Date, default: Date.now },
  }),
);

export const VisitRequest = def(
  'VisitRequest',
  S(
    {
      listingId: Schema.Types.ObjectId,
      ownerId: Schema.Types.ObjectId,
      requesterId: Schema.Types.ObjectId,
      slots: [Date],
      message: String,
      status: {
        type: String,
        enum: ['pending', 'accepted', 'declined', 'countered'],
        default: 'pending',
      },
      chosenSlot: Date,
      counterSlot: Date,
    },
    { timestamps: true },
  ),
);

const fav = S(
  { userId: Schema.Types.ObjectId, listingId: Schema.Types.ObjectId },
  { timestamps: true },
);
fav.index({ userId: 1, listingId: 1 }, { unique: true });
export const Favorite = def('Favorite', fav);

export const SavedSearch = def(
  'SavedSearch',
  S(
    {
      userId: Schema.Types.ObjectId,
      criteria: Schema.Types.Mixed,
      frequency: { type: String, enum: ['instant', 'daily', 'weekly'], default: 'daily' },
      channel: { type: String, enum: ['internal', 'email', 'whatsapp'], default: 'internal' },
      lastSentAt: Date,
    },
    { timestamps: true },
  ),
);

export const ShareLink = def(
  'ShareLink',
  S(
    {
      listingId: Schema.Types.ObjectId,
      channel: String,
      code: { type: String, unique: true },
      clicks: { type: Number, default: 0 },
    },
    { timestamps: true },
  ),
);

export const Report = def(
  'Report',
  S(
    {
      listingId: Schema.Types.ObjectId,
      targetUserId: Schema.Types.ObjectId,
      reason: {
        type: String,
        enum: [
          'scam',
          'already_rented',
          'fake_photos',
          'undeclared_intermediary',
          'misleading_price',
          'discriminatory',
          'other',
        ],
      },
      detail: String,
      authorId: Schema.Types.ObjectId,
      status: { type: String, enum: ['open', 'resolved'], default: 'open', index: true },
      decision: String,
      moderatorId: Schema.Types.ObjectId,
    },
    { timestamps: true },
  ),
);

export const Sanction = def(
  'Sanction',
  S(
    {
      userId: Schema.Types.ObjectId,
      phone: String,
      type: { type: String, enum: ['warning', 'hide_listings', 'suspend', 'ban'] },
      reason: String,
      endsAt: Date,
      createdBy: Schema.Types.ObjectId,
    },
    { timestamps: true },
  ),
);

export const FraudSignal = def(
  'FraudSignal',
  S({
    type: String,
    score: Number,
    listingId: Schema.Types.ObjectId,
    userId: Schema.Types.ObjectId,
    details: Schema.Types.Mixed,
    createdAt: { type: Date, default: Date.now },
  }),
);

export const Organization = def(
  'Organization',
  S(
    {
      name: String,
      slug: { type: String, unique: true },
      members: [
        {
          userId: Schema.Types.ObjectId,
          role: { type: String, enum: ['org_owner', 'org_admin', 'org_agent'] },
        },
      ],
    },
    { timestamps: true },
  ),
);

export const Product = def(
  'Product',
  S(
    {
      code: { type: String, unique: true },
      type: { type: String, enum: ['boost_listing', 'boost_profile'] },
      name: String,
      description: String,
      price: Number,
      currency: { type: String, default: 'XOF' },
      durationDays: Number,
      benefits: Schema.Types.Mixed,
      active: { type: Boolean, default: true },
      country: { type: String, default: 'BJ' },
    },
    { timestamps: true },
  ),
);

export const Order = def(
  'Order',
  S(
    {
      ref: { type: String, unique: true },
      userId: Schema.Types.ObjectId,
      productId: Schema.Types.ObjectId,
      productCode: String,
      productType: String,
      targetType: String,
      targetId: Schema.Types.ObjectId,
      amount: Number,
      currency: String,
      status: { type: String, enum: ['pending', 'paid', 'failed', 'refunded'], default: 'pending' },
      receiptNumber: String,
    },
    { timestamps: true },
  ),
);

export const Payment = def(
  'Payment',
  S(
    {
      orderId: Schema.Types.ObjectId,
      provider: String,
      internalRef: { type: String, unique: true },
      providerRef: String,
      idempotencyKey: { type: String, unique: true },
      amount: Number,
      currency: String,
      method: String,
      status: {
        type: String,
        enum: ['pending', 'succeeded', 'failed', 'refunded'],
        default: 'pending',
      },
      expiresAt: Date,
    },
    { timestamps: true },
  ),
);

export const WebhookEvent = def(
  'WebhookEvent',
  S({
    provider: String,
    eventId: { type: String, unique: true },
    payload: Schema.Types.Mixed,
    processedAt: Date,
  }),
);

const ledgerSchema = S({
  txnId: { type: String, index: true },
  account: String,
  debit: { type: Number, default: 0 },
  credit: { type: Number, default: 0 },
  paymentId: Schema.Types.ObjectId,
  memo: String,
  createdAt: { type: Date, default: Date.now },
});
// R4 : ledger immuable. Corrections = écritures inverses.
const forbidden = () => {
  throw new Error('ledger_immutable');
};
for (const op of [
  'updateOne',
  'updateMany',
  'findOneAndUpdate',
  'findOneAndReplace',
  'replaceOne',
  'deleteOne',
  'deleteMany',
  'findOneAndDelete',
] as const) {
  ledgerSchema.pre(op as any, forbidden);
}
ledgerSchema.pre('save', function (next) {
  if (!this.isNew) return next(new Error('ledger_immutable'));
  next();
});
export const LedgerEntry = def('LedgerEntry', ledgerSchema);

export const Promotion = def(
  'Promotion',
  S(
    {
      orderId: { type: Schema.Types.ObjectId, unique: true },
      productId: Schema.Types.ObjectId,
      productCode: String,
      ownerId: Schema.Types.ObjectId,
      targetType: { type: String, enum: ['listing', 'profile'] },
      targetId: Schema.Types.ObjectId,
      durationMs: Number,
      startsAt: Date,
      endsAt: Date,
      status: {
        type: String,
        enum: ['pending_payment', 'scheduled', 'active', 'suspended', 'completed', 'cancelled'],
        index: true,
      },
      remainingMs: Number,
      baseline: { views: Number, contacts: Number },
      stats: {
        impressions: { type: Number, default: 0 },
        clicks: { type: Number, default: 0 },
        contacts: { type: Number, default: 0 },
      },
    },
    { timestamps: true },
  ),
);

export const Notification = def(
  'Notification',
  S({
    userId: { type: Schema.Types.ObjectId, index: true },
    type: String,
    title: String,
    body: String,
    link: String,
    readAt: Date,
    createdAt: { type: Date, default: Date.now },
  }),
);

export const AuditLog = def(
  'AuditLog',
  S({
    actorId: Schema.Types.ObjectId,
    action: String,
    entity: String,
    entityId: String,
    before: Schema.Types.Mixed,
    after: Schema.Types.Mixed,
    at: { type: Date, default: Date.now },
  }),
);

export const AnalyticsEvent = def(
  'AnalyticsEvent',
  S({
    type: { type: String, index: true },
    userId: Schema.Types.ObjectId,
    anonId: String,
    props: Schema.Types.Mixed,
    at: { type: Date, default: Date.now },
  }),
);

export const Counter = def('Counter', S({ _id: String, seq: { type: Number, default: 0 } }));

export const Page = def(
  'Page',
  S(
    {
      slug: { type: String, unique: true },
      title: String,
      body: String,
      kind: { type: String, default: 'page' },
      version: { type: Number, default: 1 },
    },
    { timestamps: true },
  ),
);

/** Demande de réservation de courte durée : SANS paiement ; l'hôte accepte ou refuse (R1). */
const stayReq = S(
  {
    listingId: { type: Schema.Types.ObjectId, index: true },
    ownerId: { type: Schema.Types.ObjectId, index: true },
    guestId: { type: Schema.Types.ObjectId, index: true },
    rate: Schema.Types.Mixed, // copie du tarif choisi (code, jours, prix, horaires)
    startDate: String,
    endDate: String,
    guests: Number,
    message: String,
    total: Number,
    currency: { type: String, default: 'XOF' },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'declined', 'expired', 'cancelled'],
      default: 'pending',
      index: true,
    },
    declineReason: String,
    expiresAt: Date,
    respondedAt: Date,
  },
  { timestamps: true },
);
export const StayRequest = def('StayRequest', stayReq);

/** Message envoyé au support depuis « Aide & Support ». */
export const SupportRequest = def(
  'SupportRequest',
  S(
    {
      userId: { type: Schema.Types.ObjectId, index: true },
      subject: String,
      message: String,
      status: { type: String, enum: ['open', 'resolved'], default: 'open', index: true },
      resolvedBy: Schema.Types.ObjectId,
      resolvedAt: Date,
    },
    { timestamps: true },
  ),
);
