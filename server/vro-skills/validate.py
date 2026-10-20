"""Deterministic, network-free checks used by the packaged VRO Skills."""
import json
import sys
from decimal import Decimal

data = json.load(open(sys.argv[1], encoding="utf-8"))
benefit = data["benefit"]
i = {k: Decimal(str(v)) for k, v in benefit["inputs"].items()}
contained = i["volume"] * i["containmentPct"] / 100
self_service = contained * i["baselineCost"]
remaining = (i["volume"] - contained) * i["baselineCost"]
assist = remaining * i["ahtCutPct"] / 100
after_call = (remaining - assist) * i["afterCallReductionPct"] / 100
quality = (remaining - assist - after_call) * i["qualityAvoidancePct"] / 100
net = self_service + assist + after_call + quality - contained * i["aiRunCost"]
cash = net * i["cashConversionPct"] / 100
sample = data.get("sample", {})
increase = Decimal(str(sample.get("requestedSumInsured", 0))) - Decimal(str(sample.get("currentSumInsured", 0)))
result = {
    "annual_net_capacity": str(net),
    "annual_cash": str(cash),
    "payback_months": str(i["implementationCost"] / (cash / 12)) if cash > 0 and i["implementationCost"] > 0 else None,
    "underwriting_required": increase > Decimal(str(data["skill"]["threshold"])),
    "open_conversion_actions": [a["id"] for a in data["actions"] if a["status"] != "done" and a["cadence"] != "quarterly"],
    "controls": data["findings"],
}
print(json.dumps(result, indent=2))
