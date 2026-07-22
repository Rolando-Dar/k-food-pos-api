# K-Food POS API

Backend REST API para un sistema sencillo de **ventas y control de stock** de un restaurante coreano pequeño. Construido con **NestJS + TypeScript + TypeORM + PostgreSQL**, autenticación **JWT**, validaciones con **class-validator** y documentación **Swagger**.

Pensado para conectarse con el frontend Angular `k-food-pos`.

---

## 1. Requisitos

- Node.js 18+ (probado en Node 20/22)
- PostgreSQL 13+
- npm

---

## 2. Instalación

```bash
# 1. Instalar dependencias
npm install

# 2. Copiar variables de entorno y ajustarlas
cp .env.example .env
```

Edita `.env` con los datos de tu PostgreSQL:

```env
PORT=3000

DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=postgres
DB_PASSWORD=postgres
DB_DATABASE=k_food_pos

JWT_SECRET=super_secret_key
JWT_EXPIRES_IN=1d
```

Crea la base de datos (si no existe):

```sql
CREATE DATABASE k_food_pos;
```

> **Nota sobre `synchronize`:** En desarrollo `synchronize` está activado, por lo que TypeORM **crea las tablas automáticamente** a partir de las entidades al arrancar. En **producción** debe desactivarse (`NODE_ENV=production`) y usar **migrations** para no arriesgar pérdida de datos.

---

## 3. Seed inicial (datos de ejemplo)

Con la base de datos creada y `.env` configurado:

```bash
npm run seed
```

Esto crea:

- **Usuario administrador**: `admin` / `admin123` (nombre: "Dueña")
- **Categorías FOOD**: Ramen, Pollo coreano, Yakisoba
- **Categorías PRODUCT**: Snacks, Bebidas coreanas, Fideos instantáneos, Salsas
- **Platos (FOOD)**: Ramen clásico (35), Dakgangjeong (45), Alitas dakgangjeong (42), Yakisoba (38)
- **Productos (PRODUCT)**: Shin Ramyun (18, stock 20), Bebida coreana de uva (15, stock 12), Snack coreano picante (12, stock 3), Salsa gochujang (28, stock 4)

El seed es **idempotente**: si ya existen los registros, no los duplica.

---

## 4. Ejecutar

```bash
# Desarrollo (watch)
npm run start:dev

# Producción
npm run build
npm run start:prod
```

- API: `http://localhost:3000/api`
- Swagger: `http://localhost:3000/docs`

---

## 5. Autenticación

Todos los endpoints requieren JWT **excepto** `POST /api/auth/login`.

1. Haz login y copia el `accessToken`.
2. Envía el header en cada request: `Authorization: Bearer <accessToken>`.
3. En Swagger usa el botón **Authorize** y pega el token.

---

## 6. Endpoints principales

Prefijo global: **`/api`**

### Auth
| Método | Ruta | Descripción |
|--------|------|-------------|
| POST | `/auth/login` | Login, devuelve token |
| GET | `/auth/me` | Usuario autenticado |

### Users
`GET /users` · `GET /users/:id` · `POST /users` · `PATCH /users/:id` · `PATCH /users/:id/deactivate`

### Categories
`GET /categories` (filtros `type`, `active`) · `GET /categories/:id` · `POST /categories` · `PATCH /categories/:id` · `PATCH /categories/:id/toggle-active`

### Items
`GET /items` (filtros `type`, `categoryId`, `available`, `search`, `lowStock`) · `GET /items/:id` · `POST /items` · `PATCH /items/:id` · `PATCH /items/:id/toggle-availability`

### Sales
`POST /sales` · `GET /sales` (filtros de fecha/método/estado) · `GET /sales/:id` · `PATCH /sales/:id/cancel`

### Stock
`GET /stock` · `POST /stock/adjust` · `GET /stock/movements`

### Reports
`GET /reports/dashboard` · `GET /reports/sales-summary` · `GET /reports/top-items` · `GET /reports/low-stock`

---

## 7. Ejemplos de requests (Postman / curl)

### 7.1 Login

```http
POST http://localhost:3000/api/auth/login
Content-Type: application/json

{
  "username": "admin",
  "password": "admin123"
}
```

Respuesta:

```json
{
  "accessToken": "eyJhbGciOiJI...",
  "user": { "id": "...", "name": "Dueña", "username": "admin" }
}
```

### 7.2 Listar items disponibles

```http
GET http://localhost:3000/api/items?available=true
Authorization: Bearer <token>
```

### 7.3 Crear una venta (descuenta stock de productos)

```http
POST http://localhost:3000/api/sales
Authorization: Bearer <token>
Content-Type: application/json

{
  "saleType": "LOCAL",
  "paymentMethod": "QR",
  "discount": 0,
  "items": [
    { "itemId": "<uuid-ramen>", "quantity": 1 },
    { "itemId": "<uuid-shin-ramyun>", "quantity": 2 }
  ]
}
```

> El backend toma el **precio real desde la base de datos** (ignora cualquier precio enviado por el cliente), valida disponibilidad y stock, calcula totales, crea la venta con su detalle, descuenta stock de los productos con `manageStock=true` y registra un `StockMovement` OUT con razón `SALE`. Todo dentro de una **transacción**: si algo falla, se hace rollback.

### 7.4 Cancelar una venta (restaura stock)

```http
PATCH http://localhost:3000/api/sales/<uuid-sale>/cancel
Authorization: Bearer <token>
```

### 7.5 Ajustar stock (compra de mercadería)

```http
POST http://localhost:3000/api/stock/adjust
Authorization: Bearer <token>
Content-Type: application/json

{
  "itemId": "<uuid-producto>",
  "movementType": "IN",
  "quantity": 10,
  "reason": "STOCK_PURCHASE",
  "note": "Compra de mercadería"
}
```

### 7.6 Dashboard

```http
GET http://localhost:3000/api/reports/dashboard
Authorization: Bearer <token>
```

---

## 8. Reglas de negocio clave

- **FOOD** (platos) no manejan stock: `manageStock` siempre `false`, `stock`/`minStock` en `null`.
- **PRODUCT** (consumibles) pueden manejar stock. Si `manageStock=true`, `stock` es obligatorio (>= 0).
- Solo los PRODUCT con `manageStock=true` **descuentan stock** al venderse.
- Cada `SaleDetail` guarda un **snapshot histórico** (`itemName`, `itemType`, `unitPrice`) para que las ventas pasadas no cambien si luego se edita el item.
- Las ventas **no se eliminan físicamente**; se cancelan cambiando `status` a `CANCELLED`.

### Estrategia de ajuste de stock (`/stock/adjust`)

- `IN`: suma `quantity` al stock actual.
- `OUT`: resta `quantity` (valida que haya suficiente).
- `ADJUSTMENT`: fija el stock al **valor absoluto** indicado en `quantity` (útil para correcciones de conteo físico). El movimiento guarda `previousStock` y `newStock`.

---

## 9. Manejo de errores

Respuestas de error uniformes:

```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "message": "Stock insuficiente para \"Shin Ramyun\". Disponible: 2, solicitado: 3",
  "path": "/api/sales",
  "timestamp": "2026-01-01T12:00:00.000Z"
}
```

Casos cubiertos: credenciales inválidas, item inexistente, item no disponible, stock insuficiente, manejar stock en un FOOD, venta con lista vacía, cancelar venta ya cancelada, stock negativo, etc.

---

## 10. Estructura del proyecto

```
src/
  main.ts                  # Bootstrap, ValidationPipe, Swagger, CORS
  app.module.ts            # Wiring de módulos + TypeOrmModule.forRootAsync
  config/
    database.config.ts     # Opciones de TypeORM desde ConfigService
  common/
    enums/                 # Todos los enums del dominio
    filters/               # AllExceptionsFilter
    decorators/            # @CurrentUser
    strategies/            # SnakeNamingStrategy, DecimalTransformer
  auth/                    # JWT (strategy, guard, service, controller)
  users/                   # CRUD usuarios + bcrypt
  categories/              # CRUD categorías
  items/                   # CRUD platos/productos + validaciones
  sales/                   # Ventas (transacción crítica) + detalles
  stock-movements/         # Stock y movimientos
  reports/                 # Dashboard y reportes
  database/seeds/seed.ts   # Seed inicial
```

---

## 11. Notas de producción

- Cambiar `JWT_SECRET` por uno fuerte.
- Poner `NODE_ENV=production` para desactivar `synchronize` y usar migrations.
- Servir detrás de HTTPS y restringir CORS al dominio real del frontend.
