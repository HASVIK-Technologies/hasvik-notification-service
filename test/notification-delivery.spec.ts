import { NotificationService } from '../src/notification.service';
import { NotificationProcessor } from '../src/notification-processor.service';
import { NotificationChannel, NotificationCategory, NotificationDeliveryMode } from '@hasvik-technologies/shared-services/mongo';
import { Types } from 'mongoose';
const id = new Types.ObjectId();
const dto = { tenantId: String(new Types.ObjectId()), channel: NotificationChannel.EMAIL, category: NotificationCategory.TRANSACTIONAL, recipient: 'test@example.com', templateCode: 'WELCOME', idempotencyKey: 'test' };
function setup() {
 const log = { findOne: jest.fn().mockReturnValue({ lean: async () => null }), create: jest.fn().mockResolvedValue({ _id: id }), findById: jest.fn().mockReturnValue({ lean: async () => ({ status: 'accepted' }) }) };
 const processor = { processNext: jest.fn().mockResolvedValue(true) };
 const service = new NotificationService({ models: { notificationLog: log } } as any, processor as any);
 return { service, log, processor };
}
test('legacy request stays queued', async () => { const { service, processor } = setup(); expect((await service.create(dto)).status).toBe('queued'); expect(processor.processNext).not.toHaveBeenCalled(); });
test.each([NotificationChannel.EMAIL, NotificationChannel.WHATSAPP])('immediate %s claims persisted ID', async channel => { const { service, processor } = setup(); expect((await service.create({ ...dto, channel, deliveryMode: NotificationDeliveryMode.IMMEDIATE })).status).toBe('accepted'); expect(processor.processNext).toHaveBeenCalledWith(String(id)); });
test('immediate rejects scheduledAt', async () => { const { service, log } = setup(); await expect(service.create({ ...dto, deliveryMode: NotificationDeliveryMode.IMMEDIATE, scheduledAt: '2030-01-01T00:00:00Z' })).rejects.toThrow(); expect(log.create).not.toHaveBeenCalled(); });
test('bulk rejects immediate item', async () => { const { service } = setup(); expect((await service.bulk([{ ...dto, deliveryMode: NotificationDeliveryMode.IMMEDIATE }])).results[0].ok).toBe(false); });
test('disabled processor does not claim', async () => { const claim = jest.fn(); const processor = new NotificationProcessor({ models: { notificationLog: { findOneAndUpdate: claim } } } as any, {} as any, { get: () => 'false' } as any, {} as any); expect(await processor.processNext()).toBe(false); expect(claim).not.toHaveBeenCalled(); });
test('atomic claim miss does not send', async () => { const claim = jest.fn().mockResolvedValue(null); const processor = new NotificationProcessor({ models: { notificationLog: { findOneAndUpdate: claim } } } as any, {} as any, { get: (key: string) => key === 'NOTIFICATION_DELIVERY_ENABLED' ? 'true' : undefined } as any, {} as any); expect(await processor.processNext(String(id))).toBe(false); expect(claim.mock.calls[0][0]._id).toBe(String(id)); expect(claim.mock.calls[0][1].$set.leaseToken).toBeTruthy(); });

test('duplicate request does not trigger another send', async () => { const { service, log, processor } = setup(); const immediate = { ...dto, deliveryMode: NotificationDeliveryMode.IMMEDIATE }; await service.create(immediate); const saved = log.create.mock.calls[0][0]; log.findOne.mockReturnValue({ lean: async () => ({ _id: id, payloadHash: saved.payloadHash, status: 'accepted' }) }); expect((await service.create(immediate)).duplicate).toBe(true); expect(processor.processNext).toHaveBeenCalledTimes(1); });
