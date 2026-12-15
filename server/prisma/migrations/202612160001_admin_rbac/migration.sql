-- Additive, deny-by-default administrator RBAC foundation.
-- No administrator assignments are created by this migration.
CREATE TABLE public.roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(40) NOT NULL UNIQUE,
  description varchar(240) NOT NULL,
  status varchar(16) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','INACTIVE')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  permission_key varchar(80) NOT NULL UNIQUE,
  description varchar(240) NOT NULL,
  module varchar(40) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT permissions_key_format CHECK (permission_key ~ '^[a-z]+([.][a-z_]+)+$')
);
CREATE INDEX permissions_module_key_idx ON public.permissions(module, permission_key);

CREATE TABLE public.role_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  role_id uuid NOT NULL REFERENCES public.roles(id) ON DELETE RESTRICT,
  permission_id uuid NOT NULL REFERENCES public.permissions(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT role_permissions_pair_unique UNIQUE(role_id, permission_id)
);
CREATE INDEX role_permissions_permission_role_idx ON public.role_permissions(permission_id, role_id);

CREATE TABLE public.user_role_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.tradex_users(id) ON DELETE RESTRICT,
  role_id uuid NOT NULL REFERENCES public.roles(id) ON DELETE RESTRICT,
  assigned_by uuid REFERENCES public.tradex_users(id) ON DELETE RESTRICT,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  status varchar(16) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','REVOKED')),
  revoked_at timestamptz,
  revoked_by uuid REFERENCES public.tradex_users(id) ON DELETE RESTRICT,
  CONSTRAINT role_assignment_expiry_check CHECK (expires_at IS NULL OR expires_at > assigned_at),
  CONSTRAINT role_assignment_revocation_check CHECK (
    (status='REVOKED' AND revoked_at IS NOT NULL AND revoked_by IS NOT NULL)
    OR (status='ACTIVE' AND revoked_at IS NULL AND revoked_by IS NULL)
  )
);
CREATE UNIQUE INDEX user_role_assignments_one_active_idx
  ON public.user_role_assignments(user_id, role_id) WHERE status='ACTIVE';
CREATE INDEX user_role_assignments_user_status_expiry_idx ON public.user_role_assignments(user_id, status, expires_at);
CREATE INDEX user_role_assignments_role_status_expiry_idx ON public.user_role_assignments(role_id, status, expires_at);
CREATE INDEX user_role_assignments_assigner_time_idx ON public.user_role_assignments(assigned_by, assigned_at DESC);

CREATE TABLE public.admin_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id uuid NOT NULL REFERENCES public.tradex_users(id) ON DELETE RESTRICT,
  action varchar(80) NOT NULL,
  module varchar(40) NOT NULL,
  target_user_id uuid REFERENCES public.tradex_users(id) ON DELETE SET NULL,
  previous_values jsonb,
  new_values jsonb,
  reason varchar(500) NOT NULL CHECK (length(btrim(reason)) >= 8),
  ip_address varchar(64),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX admin_audit_logs_admin_time_idx ON public.admin_audit_logs(admin_user_id, created_at DESC);
CREATE INDEX admin_audit_logs_target_time_idx ON public.admin_audit_logs(target_user_id, created_at DESC);
CREATE INDEX admin_audit_logs_module_time_idx ON public.admin_audit_logs(module, created_at DESC);

INSERT INTO public.roles(name, description) VALUES
  ('SUPER_ADMIN','All configured non-financial administration permissions; financial access remains gated.'),
  ('FINANCE_ADMIN','Reserved finance role; permissions remain unassigned pending financial verification.'),
  ('KYC_ADMIN','KYC workflow permissions only.'),
  ('SUPPORT_ADMIN','Support workflow permissions only.'),
  ('TRADING_ADMIN','Trading configuration permissions only.'),
  ('CONTENT_ADMIN','Content management permissions only.'),
  ('READ_ONLY_ADMIN','Read-only user and administrator metadata.'),
  ('USER','Default role assigned by the database to every user.');

INSERT INTO public.permissions(permission_key,description,module) VALUES
  ('users.read','Read permitted user list fields.','users'),
  ('users.search','Search users by UID.','users'),
  ('users.view_details','Read permitted user account details.','users'),
  ('users.update_status','Update an account status.','users'),
  ('wallets.read','Read wallet metadata and balances.','wallets'),
  ('wallets.view_history','Read wallet transaction history.','wallets'),
  ('wallets.view_ledger','Read ledger details.','wallets'),
  ('wallets.reconcile','Run wallet reconciliation.','wallets'),
  ('finance.read_reports','Read finance reports.','finance'),
  ('kyc.read','Read KYC review queue.','kyc'),
  ('kyc.review','Review KYC submissions.','kyc'),
  ('kyc.approve','Approve KYC applications.','kyc'),
  ('kyc.reject','Reject KYC applications.','kyc'),
  ('support.read','Read support cases.','support'),
  ('support.reply','Reply to support cases.','support'),
  ('support.close','Close support cases.','support'),
  ('trading.read','Read trading configuration.','trading'),
  ('trading.configure','Change trading configuration.','trading'),
  ('content.read','Read content entries.','content'),
  ('content.create','Create content entries.','content'),
  ('content.update','Update content entries.','content'),
  ('content.publish','Publish content entries.','content'),
  ('admins.read','Read role, permission, and administrative audit metadata.','admins'),
  ('admins.create','Create administrator assignments.','admins'),
  ('admins.assign_roles','Assign or revoke permitted administrative roles.','admins'),
  ('admins.revoke_roles','Revoke permitted administrative roles.','admins');

-- Least privilege. No wallet/finance permission is granted to any role in this migration.
INSERT INTO public.role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM public.roles r CROSS JOIN public.permissions p
WHERE (r.name='SUPER_ADMIN' AND p.module IN ('users','admins','kyc','support','trading','content'))
   OR (r.name='KYC_ADMIN' AND p.module='kyc')
   OR (r.name='SUPPORT_ADMIN' AND p.module='support')
   OR (r.name='TRADING_ADMIN' AND p.module='trading')
   OR (r.name='CONTENT_ADMIN' AND p.module='content')
   OR (r.name='READ_ONLY_ADMIN' AND p.permission_key IN ('users.read','users.search','admins.read'));

-- Bootstrap normal users as USER; this trigger has no path for client-selected roles.
CREATE OR REPLACE FUNCTION public.assign_default_user_role() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE default_role_id uuid;
BEGIN
  SELECT id INTO default_role_id FROM public.roles WHERE name='USER' AND status='ACTIVE';
  IF default_role_id IS NULL THEN RAISE EXCEPTION 'Default USER role is not configured'; END IF;
  INSERT INTO public.user_role_assignments(user_id,role_id,assigned_by,status)
    VALUES (NEW.id,default_role_id,NULL,'ACTIVE') ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.assign_default_user_role() FROM PUBLIC;
CREATE TRIGGER tradex_users_assign_default_role AFTER INSERT ON public.tradex_users
  FOR EACH ROW EXECUTE FUNCTION public.assign_default_user_role();

-- Backfill the non-privileged USER role only. Existing users receive no admin roles.
INSERT INTO public.user_role_assignments(user_id,role_id,assigned_by,status)
SELECT u.id,r.id,NULL,'ACTIVE' FROM public.tradex_users u
CROSS JOIN public.roles r
WHERE r.name='USER' AND r.status='ACTIVE'
  AND NOT EXISTS (
    SELECT 1 FROM public.user_role_assignments a
    WHERE a.user_id=u.id AND a.role_id=r.id AND a.status='ACTIVE'
  );

CREATE OR REPLACE FUNCTION public.protect_admin_audit_log() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'Administrative audit records are immutable';
END;
$$;
CREATE TRIGGER admin_audit_logs_immutable BEFORE UPDATE OR DELETE ON public.admin_audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.protect_admin_audit_log();

-- Supabase Data API roles cannot read/write these internal tables directly.
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_role_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.roles,public.permissions,public.role_permissions,public.user_role_assignments,public.admin_audit_logs FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
    REVOKE ALL ON public.roles,public.permissions,public.role_permissions,public.user_role_assignments,public.admin_audit_logs FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
    REVOKE ALL ON public.roles,public.permissions,public.role_permissions,public.user_role_assignments,public.admin_audit_logs FROM authenticated;
  END IF;
END;
$$;
