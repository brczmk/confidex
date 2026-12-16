# database

PostgreSQL runs from the `postgres:16-alpine` image defined in `docker-compose.yml`; data lives in the
named volume `confidex-db-data`. Schema migrations and seed data arrive in Milestone 2.

`docker compose down -v` is the only documented way to wipe the data.
