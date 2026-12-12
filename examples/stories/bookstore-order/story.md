# PROJ-42 - Order total, discount and stock

As a customer I can place an order for books and see the total before paying.

AC1  An order with a subtotal above 20.00 gets 15% off.
AC2  Tax is 8% of the discounted subtotal, rounded to two decimals.
AC3  Placing an order decrements the stock of every book in it.
AC4  Ordering more than the available stock returns 409 and changes nothing.

Comments
- 2026-12-10 (product): rounding is to the nearest cent, half up.
- 2026-12-11 (eng): quantities must be positive integers; anything else is a 400.
