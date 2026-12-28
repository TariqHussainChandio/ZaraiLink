"""The parts of a checkout body the smoke tests share."""

# The buyer collects: a phone and no address (20261227080000).
COLLECT = {"fulfilment": "pickup", "contact_phone": "+923001234567"}
DELIVER = {"delivery_address": "12 Canal Road", "delivery_city": "Multan", "contact_phone": "+923001234567"}
