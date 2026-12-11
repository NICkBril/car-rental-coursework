# iCARus: Car Rental System


## Опис

Курсова робота з баз даних: backend системи оренди автомобілів.

Система зберігає дані про філії, моделі й конкретні автомобілі, клієнтів та їхні бронювання. При оформленні оренди перевіряється доступність авто на обраний період, щоб періоди оренди не перетинались. Сама оренда проходить життєвий цикл `planned -> active -> completed` (або `cancelled`), до неї створюються платежі, а після завершення клієнт може залишити відгук. Завершені оренди можна архівувати без фізичного видалення з бази даних.

Також реалізовані аналітичні запити: дохід за категоріями моделей, найприбутковіші моделі по філіях та рівні клієнтів за витратами.

Графічного інтерфейсу немає — робота демонструється через демо-скрипти, тести та pgAdmin.


## Команда

Проєкт виконано індивідуально: Бріль Микола Борисович, група ІМ-52.


## Технологічний стек

- Мова програмування: TypeScript 7.0.2, Node.js 24.11.1
- Пакетний менеджер: npm 11.6.2
- База даних: PostgreSQL 17.5
- ORM: Prisma 7.10.1 (`@prisma/adapter-pg`), складні запити через `$queryRaw`
- Тести: Vitest 5.1.2
- Контейнеризація: Docker Compose (PostgreSQL, pgAdmin, застосунок)


## Налаштування

1. Клонуй репозиторій:
   ```
   git clone https://github.com/NICkBril/car-rental-coursework.git
   cd car-rental-coursework
   ```
2. Створи файл `.env` за зразком `.env.example` і задай паролі. Пароль у `DATABASE_URL` та `TEST_DATABASE_URL` має збігатися з `POSTGRES_PASSWORD`.
3. Запусти базу:
   ```
   docker compose up -d postgres pgadmin
   ```
4. Збери образ, застосуй міграції та перевір підключення до бази:
   ```
   docker compose run --build --rm app
   ```
   Застосунок не є постійним сервером: він застосовує міграції, перевіряє підключення і завершує роботу. У разі успіху з'явиться повідомлення `Connected to database: car_rental`.
5. Наповни базу тестовими даними (команда очищає таблиці й створює дані заново):
   ```
   docker compose run --rm app npm run seed
   ```

pgAdmin: http://localhost:8080 (логін і пароль із `.env`: `PGADMIN_EMAIL`, `PGADMIN_PASSWORD`). Підключення до PostgreSQL у pgAdmin: хост `postgres`, порт `5432`, користувач і пароль із `POSTGRES_USER`, `POSTGRES_PASSWORD`.


## Запуск демо

```
docker compose run --rm app npm run demo:select
docker compose run --rm app npm run demo:create-rental
docker compose run --rm app npm run demo:complete-rental
docker compose run --rm app npm run demo:lifecycle
docker compose run --rm app npm run demo:archive-rental
docker compose run --rm app npm run demo:review
docker compose run --rm app npm run demo:rollback
docker compose run --rm app npm run demo:analytics
```

Деякі демо змінюють дані, тому перед повторним запуском роби `docker compose run --rm app npm run seed`.


## Запуск тестів

Тести працюють на окремій базі `car_rental_test`, щоб не змінювати основні дані. Один раз створи її та застосуй міграції:

```
docker compose exec postgres psql -U postgres -c "CREATE DATABASE car_rental_test;"
docker compose run --rm app npm run migrate:test
```

Створення бази потрібне лише один раз. Якщо база вже існує, PostgreSQL виведе помилку `already exists`, її можна ігнорувати. Якщо в `.env` задано інше ім'я користувача, підстав його замість `postgres`.

Усі тести:

```
docker compose run --rm app npm test
```

Окремий файл:

```
docker compose run --rm app npx vitest run test/integration/createRental.test.ts
```

Тести поділено на інтеграційні (`test/integration`, працюють із реальною БД) та модульні (`test/unit`, без БД). Перед кожним інтеграційним тестом таблиці тестової бази очищаються.


## Запуск без Docker для застосунку

PostgreSQL усе одно працює в Docker, а локально потрібні Node.js і npm. Усі команди виконуй з кореня проєкту.

1. `docker compose up -d postgres`
2. У `.env` обидві адреси мають вказувати на `localhost`, пароль збігається з `POSTGRES_PASSWORD`:
   ```
   DATABASE_URL="postgresql://postgres:<пароль>@localhost:5432/car_rental?schema=public"
   TEST_DATABASE_URL="postgresql://postgres:<пароль>@localhost:5432/car_rental_test?schema=public"
   ```
3. Встанови залежності та згенеруй Prisma Client:
   ```
   npm ci
   npx prisma generate --config prisma7.config.ts
   ```
4. Застосуй міграції та наповни базу: `npm run migrate:deploy`, `npm run seed`.
5. Для тестів створи тестову базу (див. розділ «Запуск тестів»), виконай `npm run migrate:test`, потім `npm test`.


## Структура проєкту

```
car-rental-coursework/
├── .dockerignore              # Файли, які Docker ігнорує під час build
├── .env.example               # Приклад змінних середовища
├── .gitignore                 # Ігнорувати .env, node_modules тощо
│
├── docker-compose.yml         # Конфігурація Docker
├── Dockerfile                 # Конфігурація контейнера додатку
│
├── package.json               # Залежності та npm-скрипти
├── package-lock.json          # Зафіксовані версії залежностей
│
├── prisma7.config.ts          # Конфігурація Prisma для основної БД
├── prisma.test.config.ts      # Конфігурація Prisma для тестової БД
├── vitest.config.ts           # Конфігурація тестів
│
├── README.md                  # Основна документація
│
├── diagrams/                  # Схематична діаграма бази даних
│   ├── ERmodel.mmd            # Код діаграми
│   └── ERmodel.png            # Експорт діаграми
│
├── docs/                      # Додаткова документація
│   ├── schema.md              # Пояснення схеми бази даних
│   └── queries.md             # Складні запити з поясненнями
│
├── prisma/
│   ├── schema.prisma          # Схема бази даних
│   ├── migrations/            # Міграції бази даних
│   │   ├── 20261125171518_init/
│   │   │   └── migration.sql
│   │   │
│   │   └── 20261130105324_add_rental_archived_at/
│   │       └── migration.sql
│   │
│   └── seed.ts                # Тестові дані
│
├── src/                       # Вихідний код
│   ├── lib/                   # Підключення до бази даних, помилки, правила предметної області
│   │   ├── errors.ts
│   │   ├── prisma.ts
│   │   └── rentalRules.ts
│   │
│   ├── repositories/          # Шар доступу до даних
│   │   ├── analyticsRepository.ts
│   │   ├── carModelRepository.ts
│   │   ├── carRepository.ts
│   │   ├── customerRepository.ts
│   │   └── rentalRepository.ts
│   │   
│   ├── services/              # Бізнес-логіка
│   │   ├── rentalService.ts
│   │   └── reviewService.ts
│   │
│   ├── demo/                  # Демо-скрипти
│   │   ├── analyticsDemo.ts
│   │   ├── archiveRentalDemo.ts
│   │   ├── completeRentalDemo.ts
│   │   ├── createRentalDemo.ts
│   │   ├── createReviewDemo.ts
│   │   ├── helpers.ts
│   │   ├── lifecycleDemo.ts
│   │   ├── rollbackDemo.ts
│   │   └── selectDemo.ts
│   │
│   └── index.ts               # Перевірка підключення до бази даних
│
└── test/
    ├── integration/           # Інтеграційні тести
    │   ├── analytics.test.ts
    │   ├── archiveRental.test.ts
    │   ├── createRental.test.ts
    │   ├── createReview.test.ts
    │   ├── db.test.ts
    │   ├── rentalLifecycle.test.ts
    │   └── selectQueries.test.ts
    │
    ├── unit/                  # Модульні тести
    │   └── rentalRules.test.ts
    │
    ├── helpers.ts
    ├── prisma.ts
    └── setup.ts
```


## Документація

- [Опис схеми бази даних](docs/schema.md)
- [Опис складних аналітичних запитів](docs/queries.md)
