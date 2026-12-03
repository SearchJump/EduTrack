"""Append-only histories and audit events."""

from alembic import op

revision = "40ef28a9"
down_revision = "28f360a8aca5"
branch_labels = None
depends_on = None


def upgrade():
    op.execute(
        "CREATE FUNCTION edutrack_immutable() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Append-only history'; END; $$"
    )
    for table in ["audit_events", "record_revisions", "intervention_events"]:
        op.execute(
            f"CREATE TRIGGER immutable_{table} BEFORE UPDATE OR DELETE ON {table} FOR EACH ROW EXECUTE FUNCTION edutrack_immutable()"
        )


def downgrade():
    for table in ["audit_events", "record_revisions", "intervention_events"]:
        op.execute(f"DROP TRIGGER immutable_{table} ON {table}")
    op.execute("DROP FUNCTION edutrack_immutable()")
