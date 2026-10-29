import base64
import unittest
from unittest import mock

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding, rsa

from hoops_bot import kalshi
from tests.fixtures import kalshi_market


class ParseTest(unittest.TestCase):
    def test_reads_cents_and_dollars(self):
        cents = kalshi_market("KXNBAGAME-26OCT31BOSNYK", "BOS", 62)
        dollars = kalshi_market("KXNBAGAME-26OCT31BOSNYK", "NYK", None)
        dollars["yes_ask_dollars"] = "0.4100"
        c = {x.team: x.yes_ask for x in kalshi.parse_contracts([cents, dollars])}
        self.assertEqual(c, {"Boston Celtics": 0.62, "New York Knicks": 0.41})

    def test_falls_back_to_subtitle_for_unknown_abbreviation(self):
        m = kalshi_market("KXNBAGAME-26OCT31LALGSW", "LAKE", 55, sub_title="Los Angeles L")
        self.assertEqual(kalshi.parse_contracts([m])[0].team, "Los Angeles Lakers")

    def test_skips_closed_and_unpriced_markets(self):
        closed = kalshi_market("E", "BOS", 50)
        closed["status"] = "closed"
        no_ask = kalshi_market("E", "NYK", 0)
        self.assertEqual(kalshi.parse_contracts([closed, no_ask]), [])


class SigningTest(unittest.TestCase):
    def setUp(self):
        self.key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        pem = self.key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8,
                                     serialization.NoEncryption())
        self.client = kalshi.KalshiClient("key-123", pem, kalshi.DEMO_URL)

    def test_signature_covers_timestamp_method_and_full_path(self):
        h = self.client._sign("GET", "/portfolio/balance")
        self.assertEqual(h["KALSHI-ACCESS-KEY"], "key-123")
        msg = (h["KALSHI-ACCESS-TIMESTAMP"] + "GET/trade-api/v2/portfolio/balance").encode()
        # Raises if the signature doesn't match.
        self.key.public_key().verify(
            base64.b64decode(h["KALSHI-ACCESS-SIGNATURE"]), msg,
            padding.PSS(mgf=padding.MGF1(hashes.SHA256()), salt_length=padding.PSS.DIGEST_LENGTH),
            hashes.SHA256())

    def test_order_is_a_capped_immediate_or_cancel_buy(self):
        with mock.patch.object(kalshi, "request_json", return_value={"order": {"fill_count": 3}}) as rj:
            filled = self.client.buy_yes("KXNBAGAME-26OCT31BOSNYK-BOS", 3, 0.62)
        self.assertEqual(filled, 3)
        method, url = rj.call_args.args
        body = rj.call_args.kwargs["body"]
        self.assertEqual((method, url), ("POST", kalshi.DEMO_URL + "/portfolio/orders"))
        self.assertEqual(body["yes_price_dollars"], "0.6200")
        self.assertEqual(body["time_in_force"], "immediate_or_cancel")
        self.assertEqual((body["side"], body["action"], body["count"]), ("yes", "buy", 3))

    def test_read_only_client_cannot_trade(self):
        self.assertFalse(kalshi.KalshiClient().can_trade)
        self.assertEqual(kalshi.KalshiClient()._sign("GET", "/markets"), {})


if __name__ == "__main__":
    unittest.main()
