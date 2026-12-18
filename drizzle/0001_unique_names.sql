-- Merge transaction types that have the same name: the lowest id stays, transactions and
-- companies move to it, the others are deleted. Same name but one income and one expense is not
-- merged: the unique index below fails and the names must be fixed by hand.
UPDATE "transaction" AS t SET transaction_type_id = d.keep
FROM (
	SELECT id, min(id) OVER (PARTITION BY lower(translate(btrim(name), 'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑáàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucnaaaaaeeeeiiiiooooouuuucn')), is_expense) AS keep
	FROM transaction_type
) AS d
WHERE t.transaction_type_id = d.id AND d.id <> d.keep;
--> statement-breakpoint
UPDATE company AS c SET transaction_type_id = d.keep
FROM (
	SELECT id, min(id) OVER (PARTITION BY lower(translate(btrim(name), 'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑáàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucnaaaaaeeeeiiiiooooouuuucn')), is_expense) AS keep
	FROM transaction_type
) AS d
WHERE c.transaction_type_id = d.id AND d.id <> d.keep;
--> statement-breakpoint
DELETE FROM transaction_type AS t
USING (
	SELECT id, min(id) OVER (PARTITION BY lower(translate(btrim(name), 'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑáàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucnaaaaaeeeeiiiiooooouuuucn')), is_expense) AS keep
	FROM transaction_type
) AS d
WHERE t.id = d.id AND d.id <> d.keep;
--> statement-breakpoint
CREATE UNIQUE INDEX "building_name_ci_unique" ON "building" ((lower(translate(btrim("name"), 'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑáàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucnaaaaaeeeeiiiiooooouuuucn'))));
--> statement-breakpoint
CREATE UNIQUE INDEX "company_name_ci_unique" ON "company" ((lower(translate(btrim("name"), 'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑáàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucnaaaaaeeeeiiiiooooouuuucn'))));
--> statement-breakpoint
CREATE UNIQUE INDEX "transaction_type_name_ci_unique" ON "transaction_type" ((lower(translate(btrim("name"), 'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑáàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucnaaaaaeeeeiiiiooooouuuucn'))));
