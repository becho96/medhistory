from datetime import datetime, timedelta, timezone
from unittest import IsolatedAsyncioTestCase
from unittest.mock import AsyncMock, Mock
from uuid import uuid4

from app.services.subscription_service import QuotaExceededError, SubscriptionService


class SubscriptionTests(IsolatedAsyncioTestCase):
    def setUp(self):
        self.user, self.owner = uuid4(), uuid4()
        self.future = datetime.now(timezone.utc) + timedelta(days=180)
        self.past = datetime.now(timezone.utc) - timedelta(days=1)

    def session(self, personal, family, used=4):
        db = AsyncMock()
        relation, plans, members, count = Mock(), Mock(), Mock(), Mock()
        relation.scalar_one_or_none.return_value = self.owner
        plans.all.return_value = [
            (uid, "pro" if expiry else "free", expiry)
            for uid, expiry in [(self.user, personal), (self.owner, family)]
        ]
        members.all.return_value = [(self.owner,)]
        count.scalar_one.return_value = used
        db.execute.side_effect = [relation, plans, members, count]
        return db

    async def test_personal_pro_over_family_free(self):
        for family in (None, self.past):
            usage = await SubscriptionService.get_usage(self.user, self.session(self.future, family))
            self.assertEqual(usage.billing_owner_id, self.user)
            self.assertEqual(usage.pro_expires_at, self.future)
            self.assertEqual((usage.tier, usage.limit, usage.remaining), ("pro", 100, 96))
            await SubscriptionService.assert_can_upload(self.user, self.session(self.future, family))

    async def test_active_family_pro_keeps_priority(self):
        expiry = self.future + timedelta(days=1)
        for personal in (None, self.future, self.past):
            usage = await SubscriptionService.get_usage(self.user, self.session(personal, expiry))
            self.assertEqual(usage.billing_owner_id, self.owner)
            self.assertEqual(usage.pro_expires_at, expiry)
            self.assertEqual(usage.tier, "pro")

    async def test_limits_still_apply(self):
        for expiry, limit in [(self.past, 2), (None, 2), (self.future, 100)]:
            with self.assertRaises(QuotaExceededError) as error:
                await SubscriptionService.assert_can_upload(self.user, self.session(expiry, None, limit))
            self.assertEqual(error.exception.limit, limit)
