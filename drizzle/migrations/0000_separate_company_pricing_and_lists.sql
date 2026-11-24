ALTER TABLE public.ip_company_settings ADD COLUMN company_scope text NOT NULL DEFAULT 'abv' CHECK (company_scope IN ('abv', 'alumen'));
ALTER TABLE public.ip_material_prices ADD COLUMN company_scope text NOT NULL DEFAULT 'abv' CHECK (company_scope IN ('abv', 'alumen'));
ALTER TABLE public.ip_edging_prices ADD COLUMN company_scope text NOT NULL DEFAULT 'abv' CHECK (company_scope IN ('abv', 'alumen'));
ALTER TABLE public.cutting_lists ADD COLUMN company_scope text NOT NULL DEFAULT 'abv' CHECK (company_scope IN ('abv', 'alumen'));
ALTER TABLE public.ip_company_settings DROP CONSTRAINT ip_company_settings_ip_address_key, ADD CONSTRAINT ip_company_settings_company_network_key UNIQUE (company_scope, ip_address);
ALTER TABLE public.ip_material_prices DROP CONSTRAINT ip_material_prices_ip_address_material_name_key, ADD CONSTRAINT ip_material_prices_company_network_material_key UNIQUE (company_scope, ip_address, material_name);
ALTER TABLE public.ip_edging_prices DROP CONSTRAINT ip_edging_prices_ip_address_edging_name_key, ADD CONSTRAINT ip_edging_prices_company_network_edging_key UNIQUE (company_scope, ip_address, edging_name);