from django.http import HttpResponse

def get_order_view(request):
    order_id = request.GET.get('order_id')
    # 业务逻辑处理
    return HttpResponse({'message': '订单信息获取成功'})
from rest_framework import routers

routers = [
    router.register(r'orders/(?P<order_id>\d+)/', views.get_order_view),
]
from rest_framework.response import Response

class OrderView(APIView):
    def get(self, request, order_id):
        # 业务逻辑处理
        return Response({'message': '订单信息获取成功'})
from rest_framework import serializers

class OrderSerializer(serializers.Serializer):
    order_id = serializers.IntegerField()