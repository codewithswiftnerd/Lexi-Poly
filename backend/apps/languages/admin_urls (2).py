from rest_framework.routers import SimpleRouter

from . import views

router = SimpleRouter()
router.register("clusters", views.AdminClusterViewSet, basename="admin-clusters")
router.register("dialects", views.AdminDialectViewSet, basename="admin-dialects")

urlpatterns = router.urls
