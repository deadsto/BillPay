# BillPay PostgreSQL inspection guide

Connect to the local database in Adminer with PostgreSQL, server `postgres`, database `billpay`, and the local credentials configured in `infrastructure/docker-compose.yml`. Do not share database credentials outside local development.

These read-only queries show user information without selecting password hashes.

## Users

```sql
SELECT id, full_name, email, is_active, created_at,
       '[securely hashed; value hidden]' AS password_storage
FROM users
ORDER BY id;
```

## Bills with owner email

```sql
SELECT b.id, u.email, b.bill_name, b.bill_type, b.provider,
       b.amount, b.due_date, b.is_paid
FROM bills AS b
JOIN users AS u ON u.id = b.user_id
ORDER BY u.email, b.due_date;
```

## Payments with owner and bill

```sql
SELECT p.id, u.email, b.bill_name, p.amount, p.payment_method,
       p.transaction_id, p.payment_status, p.payment_date
FROM payments AS p
JOIN users AS u ON u.id = p.user_id
JOIN bills AS b ON b.id = p.bill_id
ORDER BY p.payment_date DESC;
```

## Subscriptions

```sql
SELECT s.id, u.email, s.service_name, s.category, s.amount,
       s.billing_cycle, s.next_billing_date, s.is_active
FROM subscriptions AS s
JOIN users AS u ON u.id = s.user_id
ORDER BY u.email, s.next_billing_date;
```

## Savings goals

```sql
SELECT g.id, u.email, g.goal_name, g.target_amount, g.saved_amount,
       g.target_date, g.status
FROM savings_goals AS g
JOIN users AS u ON u.id = g.user_id
ORDER BY u.email, g.target_date;
```

## Demo record counts by user

```sql
SELECT u.email,
       (SELECT count(*) FROM bills b WHERE b.user_id = u.id) AS bills,
       (SELECT count(*) FROM payments p WHERE p.user_id = u.id) AS payments,
       (SELECT count(*) FROM subscriptions s WHERE s.user_id = u.id) AS subscriptions,
       (SELECT count(*) FROM savings_goals g WHERE g.user_id = u.id) AS savings_goals
FROM users AS u
WHERE u.email LIKE '%.demo@billpay.test'
ORDER BY u.email;
```

Avoid selecting or exporting `users.hashed_password`. The inspection script also deliberately masks that column.
