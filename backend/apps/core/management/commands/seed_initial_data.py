import os

from django.conf import settings
from django.core.management.base import BaseCommand

from apps.blog.models import BlogSiteSettings
from apps.core.models import CoreSiteSettings, NavbarMenu, User
from apps.lms.models import LMSSiteSettings, ProgrammingLanguage, PythonLibrary


class Command(BaseCommand):
    help = 'Idempotently initializes Core, Blog, and LMS singleton settings, scientific Python defaults, and superuser.'

    def add_arguments(self, parser):
        parser.add_argument('--username', default=os.environ.get('SEED_SUPERUSER_USERNAME', 'sandwip'))
        parser.add_argument('--email', default=os.environ.get('SEED_SUPERUSER_EMAIL', 'sandipdas050@gmail.com'))
        parser.add_argument('--password', default=os.environ.get('SEED_SUPERUSER_PASSWORD', '1234'))

    def handle(self, *args, **options):
        username = options['username']
        email = options['email'].strip().lower()
        password = options['password']
        if password == '1234' and not settings.DEBUG:
            self.stderr.write(
                self.style.WARNING(
                    'WARNING: Default seed password is in use while DEBUG=False. Set SEED_SUPERUSER_PASSWORD immediately.'
                )
            )

        user = User.objects.filter(email=email).first() or User.objects.filter(username=username).first()
        if not user:
            user = User.objects.create_superuser(username=username, email=email, password=password)
            self.stdout.write(self.style.SUCCESS(f'Created superuser {username} ({email}).'))
        else:
            changed = False
            if not user.is_superuser or not user.is_staff:
                user.is_superuser = True
                user.is_staff = True
                changed = True
            if changed:
                user.save(update_fields=['is_superuser', 'is_staff'])
            self.stdout.write(self.style.NOTICE(f'Superuser {user.username} ({user.email}) already exists.'))

        site_settings = CoreSiteSettings.get_solo()
        if not site_settings.navbar_menus.exists():
            defaults = [
                ('Home', NavbarMenu.TargetType.SECTION, 'home', False, 1),
                ('About', NavbarMenu.TargetType.SECTION, 'about', False, 2),
                ('Experience', NavbarMenu.TargetType.SECTION, 'experience', False, 3),
                ('Expertise', NavbarMenu.TargetType.SECTION, 'expertise', False, 4),
                ('Projects', NavbarMenu.TargetType.SECTION, 'projects', False, 5),
                ('Services', NavbarMenu.TargetType.SECTION, 'services', False, 6),
                ('Reviews', NavbarMenu.TargetType.SECTION, 'reviews', False, 7),
                ('Contact', NavbarMenu.TargetType.SECTION, 'contact', False, 8),
                ('Blog', NavbarMenu.TargetType.INTERNAL, '/blog', True, 9),
                ('LMS', NavbarMenu.TargetType.INTERNAL, '/lms', True, 10),
            ]
            for name, ttype, tid, new_tab, order in defaults:
                NavbarMenu.objects.create(
                    settings=site_settings,
                    name=name,
                    target_type=ttype,
                    target_identifier=tid,
                    open_in_new_tab=new_tab,
                    is_visible=True,
                    display_order=order,
                )
            self.stdout.write(self.style.SUCCESS('Seeded default CoreSiteSettings and NavbarMenu items.'))

        BlogSiteSettings.get_solo()
        LMSSiteSettings.get_solo()

        ProgrammingLanguage.objects.get_or_create(
            slug='python',
            defaults={
                'name': 'Python',
                'runtime_identifier': 'python3-scientific',
                'is_active': True,
                'is_default': True,
                'display_order': 1,
            },
        )
        default_libs = [
            ('NumPy', 'numpy', 'Numerical arrays, linear algebra, and scientific computing', 1),
            ('Pandas', 'pandas', 'Tabular data analysis and DataFrames', 2),
            ('Matplotlib', 'matplotlib', '2D scientific plotting and publication graphs', 3),
            ('Seaborn', 'seaborn', 'Statistical data visualization built on Matplotlib', 4),
            ('SciPy', 'scipy', 'Differential equations, integration, optimization, and signal processing', 5),
            ('Scikit-learn', 'scikit-learn', 'Machine learning models, preprocessing, and evaluation', 6),
        ]
        for display_name, package_name, desc, order in default_libs:
            PythonLibrary.objects.get_or_create(
                package_name=package_name,
                defaults={
                    'display_name': display_name,
                    'description': desc,
                    'is_preloaded': True,
                    'display_order': order,
                },
            )
        self.stdout.write(self.style.SUCCESS('Initialized Blog/LMS site settings and Python scientific runtime defaults.'))
