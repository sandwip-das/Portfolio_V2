from datetime import date, time, timedelta
from decimal import Decimal

from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.blog.models import BlogCategory, BlogPost, BlogPostTag, BlogSiteSettings, BlogTag
from apps.core.models import (
    AcademicBackground,
    CoreSiteSettings,
    Experience,
    ProfessionalTraining,
    Project,
    ProjectTechnology,
    Review,
    Service,
    ServiceFeature,
    SkillCategory,
    SkillItem,
    SocialLink,
    Technology,
    User,
)
from apps.lms.models import (
    AccessCode,
    Assessment,
    AssessmentQuestion,
    Course,
    CourseCategory,
    ExampleLibrary,
    Exercise,
    LMSSiteSettings,
    Lesson,
    LessonCodeExample,
    Module,
    ProgrammingLanguage,
    PromoCode,
    PythonLibrary,
    QuestionOption,
    hash_access_code,
)


class Command(BaseCommand):
    help = 'Idempotently seeds realistic showcase content across Core, Blog, and Python-first LMS.'

    def handle(self, *args, **options):
        admin_user = (
            User.objects.filter(is_superuser=True, is_active=True).order_by('id').first()
        )
        if not admin_user:
            self.stdout.write(self.style.ERROR('Run seed_initial_data first to create the superuser.'))
            return

        # 1. Core Showcase Seed
        core_settings = CoreSiteSettings.get_solo()
        BlogSiteSettings.get_solo()
        LMSSiteSettings.get_solo()

        SocialLink.objects.get_or_create(
            settings=core_settings,
            platform_name='GitHub',
            defaults={'profile_url': 'https://github.com/sandwip-das', 'display_order': 1},
        )
        SocialLink.objects.get_or_create(
            settings=core_settings,
            platform_name='LinkedIn',
            defaults={'profile_url': 'https://linkedin.com', 'display_order': 2},
        )

        AcademicBackground.objects.get_or_create(
            settings=core_settings,
            institution_name='Department of Physics',
            degree_name='M.Sc. in Computational & Solid State Physics',
            defaults={
                'summary_text': 'Focused on numerical solutions to quantum bound states and semiconductor band structures.',
                'display_order': 1,
            },
        )

        Experience.objects.get_or_create(
            settings=core_settings,
            company_name='Scientific Computing Lab',
            designation='Python & ML Systems Architect',
            start_date=date(2024, 1, 15),
            defaults={
                'is_current': True,
                'description': 'Designing Django REST APIs, Next.js SSR applications, and scientific Python simulation pipelines.',
            },
        )

        tech_specs = [
            ('Python', '#3776ab'),
            ('NumPy', '#4dabcf'),
            ('SciPy', '#0054a6'),
            ('Pandas', '#e70488'),
            ('Django REST', '#092e20'),
            ('Next.js', '#f97316'),
        ]
        tech_map = {}
        for tname, color in tech_specs:
            obj, _ = Technology.objects.get_or_create(
                name=tname,
                defaults={'dominant_color': color},
            )
            tech_map[tname] = obj

        cat_sci, _ = SkillCategory.objects.get_or_create(
            settings=core_settings,
            name='Scientific Python & Physics Modeling',
            defaults={'display_order': 1},
        )
        for idx, name in enumerate(['Python', 'NumPy', 'SciPy', 'Pandas'], start=1):
            SkillItem.objects.get_or_create(
                category=cat_sci,
                name=name,
                defaults={'technology': tech_map[name], 'is_featured_card': idx <= 2, 'display_order': idx},
            )

        cat_web, _ = SkillCategory.objects.get_or_create(
            settings=core_settings,
            name='Full-Stack Web Engineering',
            defaults={'display_order': 2},
        )
        for idx, (label, tech_key) in enumerate([('Django REST Framework', 'Django REST'), ('Next.js & TypeScript', 'Next.js')], start=1):
            SkillItem.objects.get_or_create(
                category=cat_web,
                name=label,
                defaults={'technology': tech_map[tech_key], 'is_featured_card': idx == 1, 'display_order': idx},
            )

        ProfessionalTraining.objects.get_or_create(
            settings=core_settings,
            course_name='Machine Learning Specialization',
            organization_name='DeepLearning.AI',
            defaults={'record_type': ProfessionalTraining.RecordType.CERTIFICATION, 'delivery_mode': 'online', 'display_order': 1},
        )
        ProfessionalTraining.objects.get_or_create(
            settings=core_settings,
            course_name='Numerical Methods for Differential Equations',
            organization_name='Scientific Computing Workshop',
            defaults={'record_type': ProfessionalTraining.RecordType.TRAINING, 'delivery_mode': 'online', 'display_order': 2},
        )

        proj1, created_p1 = Project.objects.get_or_create(
            settings=core_settings,
            slug='quantum-bound-state-solver',
            defaults={
                'title': '1D & 2D Quantum Bound State Solver',
                'description': 'Interactive finite-difference and spectral Hamiltonian solver built with NumPy, SciPy, and Matplotlib.',
                'live_link': 'https://www.sandwipdas.com',
                'repo_link': 'https://github.com/sandwip-das',
                'is_featured': True,
                'display_order': 1,
            },
        )
        if created_p1:
            ProjectTechnology.objects.get_or_create(project=proj1, technology=tech_map['Python'])
            ProjectTechnology.objects.get_or_create(project=proj1, technology=tech_map['NumPy'])
            ProjectTechnology.objects.get_or_create(project=proj1, technology=tech_map['SciPy'])

        svc1, created_s1 = Service.objects.get_or_create(
            settings=core_settings,
            title='Scientific Python & Simulation Consulting',
            defaults={'short_summary': 'Custom numerical modeling, differential equation solvers, and data analysis pipelines.', 'display_order': 1},
        )
        if created_s1:
            ServiceFeature.objects.get_or_create(service=svc1, feature_text='Vectorized NumPy / SciPy optimization', display_order=1)
            ServiceFeature.objects.get_or_create(service=svc1, feature_text='Interactive Matplotlib / Seaborn dashboards', display_order=2)

        Review.objects.get_or_create(
            reviewer_name='Dr. A. Rahman',
            defaults={
                'profession': 'Physics Researcher',
                'location': 'Dhaka',
                'rating': 5,
                'comment': 'Clean numerical architecture and crystal-clear visualizations for our solid-state band calculations.',
                'is_approved': True,
                'is_read': True,
            },
        )

        # 2. Blog Articles Seed (with H2/H3 headers for Sticky TOC & KaTeX)
        blog_cat, _ = BlogCategory.objects.get_or_create(name='Computational Physics', defaults={'badge_color': '#f97316'})
        tag_np, _ = BlogTag.objects.get_or_create(name='NumPy')
        tag_qm, _ = BlogTag.objects.get_or_create(name='Quantum Mechanics')

        post1, created_bp1 = BlogPost.objects.get_or_create(
            slug='solving-1d-schrodinger-equation-python',
            defaults={
                'author': admin_user,
                'category': blog_cat,
                'title': 'Solving the 1D Schrodinger Equation with NumPy and SciPy',
                'excerpt': 'Discretize the quantum Hamiltonian operator on a uniform spatial grid and extract eigenstates cleanly.',
                'status': BlogPost.Status.PUBLISHED,
                'is_featured_on_home': True,
                'enable_drop_cap': True,
                'content': (
                    '<h2>1. Problem Formulation</h2>'
                    '<p>The time-independent Schrodinger equation reads $\\hat{H}\\psi(x) = E\\psi(x)$ where '
                    '$\\hat{H} = -\\frac{\\hbar^2}{2m}\\frac{d^2}{dx^2} + V(x)$.</p>'
                    '<h2>2. Finite-Difference Matrix Discretization</h2>'
                    '<p>Using central finite differences across $N$ interior points converts the differential operator '
                    'into a symmetric tridiagonal matrix suitable for fast eigenvalue decomposition.</p>'
                    '<pre><code>import numpy as np\nfrom scipy.linalg import eigh_tridiagonal\n# Diagonal and off-diagonal terms\n</code></pre>'
                    '<h3>3. Boundary Conditions and Normalization</h3>'
                    '<p>Enforcing vanishing wavefunctions at box boundaries ensures discrete quantized energy levels $E_n \\propto n^2$.</p>'
                ),
            },
        )
        if created_bp1:
            BlogPostTag.objects.get_or_create(post=post1, tag=tag_np)
            BlogPostTag.objects.get_or_create(post=post1, tag=tag_qm)

        # 3. LMS Courses Seed (Free + Hybrid + Paid with Quizzes, Exams & Promo Codes)
        py_lang, _ = ProgrammingLanguage.objects.get_or_create(
            slug='python',
            defaults={'name': 'Python', 'runtime_identifier': 'python3-scientific', 'is_active': True, 'is_default': True, 'display_order': 1},
        )
        lib_np, _ = PythonLibrary.objects.get_or_create(package_name='numpy', defaults={'display_name': 'NumPy'})
        lib_plt, _ = PythonLibrary.objects.get_or_create(package_name='matplotlib', defaults={'display_name': 'Matplotlib'})

        cat_lms_py, _ = CourseCategory.objects.get_or_create(name='Core Python & Scientific Stack', defaults={'display_order': 1})
        cat_lms_phy, _ = CourseCategory.objects.get_or_create(name='Quantum & Solid State Physics', defaults={'display_order': 2})

        c_numpy, _ = Course.objects.get_or_create(
            slug='python-numpy-scientific-computing',
            defaults={
                'category': cat_lms_py,
                'instructor': admin_user,
                'primary_language': py_lang,
                'title': 'Python & NumPy for Scientific Computing',
                'short_nav_label': 'NUMPY',
                'short_description': 'Master vectorized arrays, linear algebra, and scientific plotting with Python.',
                'course_type': Course.CourseType.HYBRID,
                'price': Decimal('1500.00'),
                'currency': 'BDT',
                'is_featured_on_home': True,
                'show_in_tech_bar': True,
                'is_published': True,
                'display_order': 1,
            },
        )

        mod1, _ = Module.objects.get_or_create(
            course=c_numpy,
            title='Module 1: Vectorized NumPy Basics (Free)',
            defaults={'access_level': Module.AccessLevel.FREE, 'display_order': 1},
        )
        mod2, _ = Module.objects.get_or_create(
            course=c_numpy,
            title='Module 2: Eigenvalues & Scientific Plots (Paid)',
            defaults={'access_level': Module.AccessLevel.PAID, 'display_order': 2},
        )

        les1, _ = Lesson.objects.get_or_create(
            module=mod1,
            slug='ndarray-creation-and-broadcasting',
            defaults={
                'title': 'ndarray Creation & Vector Broadcasting',
                'access_level': Lesson.AccessLevel.FREE,
                'display_order': 1,
                'text_content': (
                    '<h2>Why Vectorize in Python?</h2>'
                    '<p>NumPy executes contiguous C-backed loops instead of Python object iteration. '
                    'For a wave vector $k$ and grid $x$, computing $\\sin(kx)$ happens elementwise in microseconds.</p>'
                ),
            },
        )
        Lesson.objects.get_or_create(
            module=mod2,
            slug='matrix-diagonalization-in-physics',
            defaults={
                'title': 'Hermitian Diagonalization in Physics',
                'access_level': Lesson.AccessLevel.PAID,
                'display_order': 1,
                'text_content': '<p>Use <code>numpy.linalg.eigh</code> to compute real eigenvalues of quantum Hamiltonians.</p>',
            },
        )

        ex1, created_ex1 = LessonCodeExample.objects.get_or_create(
            lesson=les1,
            title='Compute Kinetic Energies Vectorized',
            defaults={
                'language': py_lang,
                'starter_code': "import numpy as np\nv = np.array([1.0, 2.5, 4.0])\nm = 2.0\nke = 0.5 * m * (v ** 2)\nprint('Kinetic Energies (J):', ke.tolist())",
                'expected_output': 'Kinetic Energies (J): [1.0, 6.25, 16.0]',
            },
        )
        if created_ex1:
            ExampleLibrary.objects.get_or_create(example=ex1, library=lib_np)

        Exercise.objects.get_or_create(
            course=c_numpy,
            lesson=les1,
            title='Check Array Dimensions',
            defaults={
                'prompt': 'Fill in the NumPy attribute name that returns the tuple of array dimensions:',
                'expected_answer_text': 'shape',
                'hint': 'It starts with the letter s and is a 5-letter property on ndarray.',
            },
        )

        quiz1, created_q1 = Assessment.objects.get_or_create(
            course=c_numpy,
            module=mod1,
            title='Module 1 Practice Quiz',
            defaults={
                'assessment_type': Assessment.AssessmentType.PRACTICE_QUIZ,
                'access_level': Assessment.AccessLevel.FREE,
                'questions_per_attempt': 1,
                'pass_percentage': Decimal('60.00'),
            },
        )
        if created_q1:
            qq1 = AssessmentQuestion.objects.create(
                assessment=quiz1,
                question_format=AssessmentQuestion.QuestionFormat.MCQ,
                pool_tier=1,
                question_text='Which function generates N evenly spaced points between a start and stop value inclusive?',
                marks=Decimal('10.00'),
            )
            QuestionOption.objects.create(
                question=qq1,
                option_text='np.linspace(0, 1, N)',
                is_correct=True,
                explanation='Correct: np.linspace creates evenly spaced samples including endpoints by default.',
                display_order=1,
            )
            QuestionOption.objects.create(
                question=qq1,
                option_text='np.random.rand(N)',
                is_correct=False,
                explanation='Incorrect: np.random.rand produces uniform random floats in [0, 1), not evenly spaced grid points.',
                display_order=2,
            )

        PromoCode.objects.get_or_create(
            code='SCIPY20',
            defaults={
                'description': '20% Launch Discount for Python & NumPy Course',
                'course': c_numpy,
                'discount_percentage': Decimal('20.00'),
                'valid_until': timezone.now() + timedelta(days=90),
                'created_by': admin_user,
            },
        )

        c_quantum, created_cq = Course.objects.get_or_create(
            slug='computational-quantum-mechanics-python',
            defaults={
                'category': cat_lms_phy,
                'instructor': admin_user,
                'primary_language': py_lang,
                'title': 'Computational Quantum Mechanics with Python',
                'short_nav_label': 'QUANTUM',
                'short_description': 'Wavepackets, tunneling barriers, harmonic oscillators, and finite-well solvers.',
                'course_type': Course.CourseType.PAID,
                'price': Decimal('2500.00'),
                'currency': 'BDT',
                'is_featured_on_home': True,
                'show_in_tech_bar': True,
                'is_published': True,
                'display_order': 2,
            },
        )
        if created_cq:
            PromoCode.objects.get_or_create(
                code='QUANTUM25',
                defaults={
                    'description': '25% Student Discount',
                    'course': c_quantum,
                    'discount_percentage': Decimal('25.00'),
                    'valid_until': timezone.now() + timedelta(days=90),
                    'created_by': admin_user,
                },
            )
            raw_demo_access = 'DEMO-QUANTUM-2026'
            if not AccessCode.objects.filter(code_hash=hash_access_code(raw_demo_access)).exists():
                AccessCode.issue_raw_code(
                    raw_demo_access,
                    applies_to_all_paid=True,
                    max_uses=25,
                    created_by=admin_user,
                )

        self.stdout.write(self.style.SUCCESS('Seeded realistic Core, Blog, and Python LMS demo content idempotently.'))
