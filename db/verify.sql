-- db:verify runs this entire script in a transaction and rolls it back.
DO $$
DECLARE
    owner_id UUID;
    other_id UUID;
    event_key UUID;
    endpoint_key UUID;
    other_endpoint UUID;
    job deliveries%ROWTYPE;
    address TEXT := gen_random_uuid()::text || '@example.test';
    col TEXT;
    invalid_update TEXT;
BEGIN
    INSERT INTO users (name, email) VALUES ('Owner', address) RETURNING id INTO owner_id;
    INSERT INTO users (name, email) VALUES ('Other', 'other-' || address) RETURNING id INTO other_id;
    BEGIN
        INSERT INTO users (name, email) VALUES ('Duplicate', address);
        RAISE EXCEPTION 'Duplicate email accepted';
    EXCEPTION WHEN unique_violation THEN NULL;
    END;
    BEGIN
        INSERT INTO users (name, email) VALUES ('Upper', upper(address));
        RAISE EXCEPTION 'Noncanonical email accepted';
    EXCEPTION WHEN check_violation THEN NULL;
    END;

    INSERT INTO events (user_id, event_type, payload)
        VALUES (owner_id, 'order.created', '{"amount":500}') RETURNING id INTO event_key;
    INSERT INTO endpoints (user_id, name, url)
        VALUES (owner_id, 'Receiver', 'https://example.test') RETURNING id INTO endpoint_key;
    INSERT INTO endpoints (user_id, name, url)
        VALUES (other_id, 'Other receiver', 'https://other.example.test') RETURNING id INTO other_endpoint;
    BEGIN
        INSERT INTO deliveries (user_id, event_id, endpoint_id)
            VALUES (owner_id, event_key, other_endpoint);
        RAISE EXCEPTION 'Cross-user delivery accepted';
    EXCEPTION WHEN foreign_key_violation THEN NULL;
    END;
    INSERT INTO deliveries (user_id, event_id, endpoint_id)
        VALUES (owner_id, event_key, endpoint_key) RETURNING * INTO job;
    IF job.status <> 'pending' OR job.attempt_count <> 0 OR job.max_attempts <> 3
       OR job.next_attempt_at IS NULL THEN RAISE EXCEPTION 'Incorrect defaults'; END IF;

    -- Changing either parent owner would invalidate the same delivery.
    FOREACH col IN ARRAY ARRAY['events','endpoints'] LOOP
        BEGIN
            EXECUTE format('UPDATE %I SET user_id = $1 WHERE id = $2', col)
                USING other_id, CASE WHEN col = 'events' THEN event_key ELSE endpoint_key END;
            RAISE EXCEPTION 'Ownership check failed for %', col;
        EXCEPTION WHEN foreign_key_violation THEN NULL;
        END;
    END LOOP;

    FOREACH invalid_update IN ARRAY ARRAY[
        'attempt_count = -1', 'max_attempts = 0', 'next_attempt_at = NULL',
        'status = ''retrying'', next_attempt_at = NULL'
    ] LOOP
        BEGIN
            EXECUTE 'UPDATE deliveries SET ' || invalid_update || ' WHERE id = $1' USING job.id;
            RAISE EXCEPTION 'Accepted %', invalid_update;
        EXCEPTION WHEN check_violation THEN NULL;
        END;
    END LOOP;

    INSERT INTO delivery_attempts (delivery_id, attempt_number, status, duration_ms)
        VALUES (job.id, 1, 'failed', 10), (job.id, 2, 'succeeded', 0);
    BEGIN
        INSERT INTO delivery_attempts (delivery_id, attempt_number) VALUES (job.id, 1);
        RAISE EXCEPTION 'Duplicate attempt accepted';
    EXCEPTION WHEN unique_violation THEN NULL;
    END;
    BEGIN
        INSERT INTO delivery_attempts (delivery_id, attempt_number) VALUES (job.id, 0);
        RAISE EXCEPTION 'Zero attempt accepted';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    BEGIN
        INSERT INTO delivery_attempts (delivery_id, attempt_number, duration_ms) VALUES (job.id, 3, -1);
        RAISE EXCEPTION 'Negative duration accepted';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    BEGIN
        DELETE FROM deliveries WHERE id = job.id;
        RAISE EXCEPTION 'Deletion of attempt history allowed';
    EXCEPTION WHEN foreign_key_violation THEN NULL;
    END;
    UPDATE deliveries SET status = 'succeeded', next_attempt_at = NULL, attempt_count = 2
        WHERE id = job.id RETURNING * INTO job;
    IF job.updated_at <= job.created_at THEN RAISE EXCEPTION 'Timestamp not refreshed'; END IF;
    IF EXISTS (
        SELECT 1 FROM unnest(ARRAY['events_user_created_idx', 'deliveries_event_idx',
            'deliveries_endpoint_idx', 'deliveries_due_idx']) AS idx WHERE to_regclass(idx) IS NULL
    ) THEN RAISE EXCEPTION 'Missing index'; END IF;
END;
$$;
