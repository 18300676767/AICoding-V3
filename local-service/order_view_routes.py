from rest_framework import routers

routers = [
    router.register(r'orders/(?P<order_id>\d+)/', views.get_order_view),
]