"""The public connector directory remains readable when automatic guest accounts are disabled."""
import os
import tempfile
import unittest
from unittest.mock import Mock, patch


class ConnectorBrowsingTests(unittest.TestCase):
    def setUp(self):
        self.home = tempfile.TemporaryDirectory()
        self.addCleanup(self.home.cleanup)
        env = patch.dict(os.environ, HERMES_HOME=self.home.name)
        env.start()
        self.addCleanup(env.stop)
        import tui_gateway.server as server
        from tools.connectors.gateway.config import ConnectorConfig

        self.server = server
        self.config = self.patch("tools.connectors.gateway.config.load_config", return_value=ConnectorConfig())
        self.patch("tools.connectors.gateway.config.managed_tools_rolled_out", return_value=False)
        self.patch("tools.managed_tool_gateway._read_nous_provider_state", return_value=None)
        self.patch("tools.managed_tool_gateway.read_nous_access_token", return_value=None)
        self.peek = self.patch("tools.managed_tool_gateway.peek_nous_access_token", return_value=None)
        self.patch("hermes_cli.anon_auth.mint_guest", side_effect=AssertionError("unexpected identity creation"))
        self.patch("hermes_cli.free_tier_offer.note_connected_apps_seen")
        self.requests = []

        def request(method, url, *, headers=None, **_):
            self.requests.append((method, url, headers or {}))
            self.assertTrue(url.endswith("/api/v1/connectors/catalog/public"))
            response = Mock(status_code=200, headers={})
            response.json.return_value = {"connectors": [{
                "slug": "notion", "name": "Notion", "description": "Docs",
                "category": "Productivity", "logoUrl": None, "state": "live"
            }]}
            return response

        self.patch("tools.connectors.portal.client._default_transport", return_value=Mock(request=request))

    def patch(self, name, **kwargs):
        patcher = patch(name, **kwargs)
        value = patcher.start()
        self.addCleanup(patcher.stop)
        return value

    def call(self, method, params=None):
        return self.server.handle_request({
            "jsonrpc": "2.0", "id": 1, "method": method, "params": params or {}
        })

    def test_signed_out_catalog_is_public_and_list_is_empty_but_available(self):
        catalog = self.call("connectors.catalog")
        self.assertIn("result", catalog, catalog)
        self.assertEqual([row["slug"] for row in catalog["result"]["connectors"]], ["notion"])
        self.assertEqual(len(self.requests), 1)
        self.assertNotIn("Authorization", self.requests[0][2])
        self.assertEqual(
            self.call("connectors.list", {"owner": {"type": "account"}})["result"],
            {"available": True, "connectors": []},
        )
        self.assertEqual(self.call("connectors.accounts")["result"], {"accounts": []})

    def test_connect_requires_explicit_authentication(self):
        response = self.call("connectors.connect", {
            "owner": {"type": "account"}, "connectors": ["notion"]
        })
        self.assertEqual(response["error"]["data"]["reason"], "NEEDS_NOUS_AUTH")
        self.assertEqual(self.requests, [])

    def test_disabling_connectors_still_closes_the_catalog(self):
        from tools.connectors.gateway.config import ConnectorConfig
        self.config.return_value = ConnectorConfig(enabled=False)
        self.assertEqual(self.call("connectors.catalog")["error"]["data"]["reason"], "CONNECTORS_UNAVAILABLE")
        self.assertEqual(
            self.call("connectors.list", {"owner": {"type": "account"}})["result"],
            {"available": False, "connectors": []},
        )
        self.assertEqual(self.requests, [])

    def test_signed_in_accounts_still_require_connector_access(self):
        self.peek.return_value = "test-token"
        self.assertEqual(self.server._account_gate_closed(1, public_read=True)["error"]["data"]["reason"],
                         "CONNECTORS_UNAVAILABLE")
        with patch("tools.connectors.gateway.config.managed_tools_rolled_out", return_value=True):
            self.assertIsNone(self.server._account_gate_closed(1))
