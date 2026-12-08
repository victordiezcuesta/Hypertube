.PHONY: all up down stop logs db clean fclean re

all: up

up:
	docker compose up -d --build

down:
	docker compose down

stop:
	docker compose stop

logs:
	docker compose logs -f

db:
	docker compose exec db sh -c 'psql -U $$POSTGRES_USER -d $$POSTGRES_DB'

clean:
	docker compose down --remove-orphans

fclean:
	docker compose down -v --remove-orphans --rmi local

re: fclean up
