from django.urls import path
from django.views.i18n import JavaScriptCatalog
from django.views.generic import TemplateView

from . import views

import os
BUILD_ID = os.environ.get("RENDER_GIT_COMMIT", "dev")[:12]

urlpatterns = [
    path('', views.index, name='index'),
    path('robots.txt', views.robots_view, name='robots_view'),
    path('sitemap.xml', views.sitemap_view, name='sitemap_view'),
    path('create-event/', views.new_event_view, name='new_event_view'),
    path('save-event/', views.save_event_view, name='save_event_view'),
    path('open-event/', views.open_event_view, name='open_event_view'),
    path('participate/<str:eventID>', views.participate_view, name='participate_view'),
    path('add-participant/', views.add_participant_view, name='add_participant_view'),
    path('add-reaction/<str:eventID>', views.add_reaction_view, name='add_reaction_view'),
    path('get-reactions/<str:eventID>', views.get_reactions_view, name='get_reactions_view'),
    path('edit-event/<str:eventID>', views.edit_event_view, name='edit_event_view'),
    path('update-event/', views.update_event_view, name='update_event_view'),
    path('modify-participants/', views.modify_participants_view, name='modify_participants_view'),
    path('cancel-event/', views.cancel_event_view, name='cancel_event_view'),
    path('reactivate-event/', views.reactivate_event_view, name='reactivate_event_view'),
    path('confirm-date/', views.confirm_date_view, name='confirm_date_view'),
    path('password-check', views.password_check_view, name="password_check"),
    path('logout/<str:eventID>', views.logout_event, name='logout_event_view'),
    path('history/', views.history_view, name='history_view'),
    path('about-us/', views.about_us_view, name='about_us_view'),
    path('privacy/', views.privacy_view, name='privacy_view'),
    path('jsi18n/', JavaScriptCatalog.as_view(), name='javascript-catalog'),
    path(
        'sw', (TemplateView.as_view(
            template_name="events/sw.js", content_type='application/javascript', extra_context={'build_id': BUILD_ID}
        )), name='sw'
    ),
    # Fixed address: Chrome uses it to update the installed app (icons, colors, name)
    path(
        'manifest.webmanifest', TemplateView.as_view(
            template_name="events/manifest.webmanifest", content_type='application/manifest+json'
        ), name='manifest'
    ),
]
