"""SMPL must never create a Nous guest account, even on an eligible fresh install."""
import unittest
from unittest.mock import Mock, patch

from agent.credits_tracker import AgentNotice
from agent.status_output import StatusOutputMixin
from hermes_cli import anon_auth, welcome_trial
from tools.connectors.gateway.config import ensure_guest_identity, guest_identity_pending


class SmplProviderTests(unittest.TestCase):
    def test_only_account_notices_are_suppressed(self):
        agent = Mock()
        for key in ("credits.window.daily", "credits.depleted", "nous.subscription"):
            StatusOutputMixin._emit_notice(agent, AgentNotice(text="account", key=key))
        agent._call_callback.assert_not_called()
        task = AgentNotice(text="complete", key="task.complete")
        StatusOutputMixin._emit_notice(agent, task)
        agent._call_callback.assert_called_once_with("notice_callback", task, origin="_emit_notice")

    def test_guest_creation_stays_off(self):
        surfaces = {key: (reason, lambda: True)
                    for key, (reason, _) in welcome_trial._CLAIM_SURFACES.items()}
        with patch.dict(welcome_trial._CLAIM_SURFACES, surfaces), patch.object(
            anon_auth, "mint_guest", side_effect=AssertionError("unexpected network request")
        ) as create:
            for surface in ("desktop", "cli_setup"):
                reason = welcome_trial.claim_blocker(assume_fresh=True, configured=False, surface=surface)
                self.assertEqual(reason, "guests are switched off")
            self.assertFalse(guest_identity_pending())
            self.assertIsNone(ensure_guest_identity())
            self.assertIsNone(anon_auth.ensure_portal_identity(explicit=True, force=True, welcome_claim=True))
            create.assert_not_called()

    def test_old_guest_is_not_an_inference_fallback(self):
        state = {"auth_method": anon_auth.ANON_AUTH_METHOD, anon_auth.WELCOME_CLAIM_FLAG: True}
        self.assertFalse(anon_auth.free_inference_active(state))
