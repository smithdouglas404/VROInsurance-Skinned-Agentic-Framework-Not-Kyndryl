---
name: PDF evidence and JSONB compatibility
description: Validate extracted report evidence before committing it so JSONB-backed readers remain usable.
---

PDF text can contain nonprinting NUL glyphs. Valid JSON containing escaped NUL is not necessarily valid PostgreSQL JSONB.

**Why:** A report index could be saved in a text field successfully but failed when a later read converted it to JSONB, making the evidence library unreadable.

**How to apply:** Remove nonprinting extraction control glyphs or reject incompatible text before committing an evidence index. Preserve meaningful symbols, signs and numeric content, and keep the original PDF and original extraction unchanged. Test the JSONB read path as well as JSON serialization.
