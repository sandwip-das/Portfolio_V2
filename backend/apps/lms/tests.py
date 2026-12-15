from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from .models import (
    AccessCode,
    Assessment,
    AssessmentQuestion,
    Certificate,
    CodeRedemption,
    Course,
    CourseCategory,
    Enrollment,
    Exercise,
    LMSSiteSettings,
    Lesson,
    Module,
    ProgrammingLanguage,
    PromoCode,
    QuestionOption,
)

User = get_user_model()


class LMSWorkflowSecurityAndCommerceTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin_prefix = f'/{settings.CUSTOM_ADMIN_API_PREFIX}'
        self.admin_user = User.objects.create_superuser(
            username='lms_admin',
            email='admin@lms.test',
            password='StrongPassword123!',
        )
        self.learner = User.objects.create_user(
            username='physics_student',
            email='student@lms.test',
            password='StrongPassword123!',
        )
        self.site_settings = LMSSiteSettings.get_solo()
        self.lang = ProgrammingLanguage.objects.create(name='Python', runtime_identifier='python3-scientific', is_default=True)
        self.category = CourseCategory.objects.create(name='Quantum & Computational Physics')
        self.course = Course.objects.create(
            category=self.category,
            instructor=self.admin_user,
            primary_language=self.lang,
            title='Computational Quantum Mechanics with Python',
            short_nav_label='QUANTUM',
            short_description='Solve wavefunctions using NumPy and SciPy.',
            course_type=Course.CourseType.HYBRID,
            price=Decimal('2000.00'),
            currency='BDT',
            is_published=True,
        )
        self.free_mod = Module.objects.create(course=self.course, title='Module 1: Setup', access_level=Module.AccessLevel.FREE, display_order=1)
        self.paid_mod = Module.objects.create(course=self.course, title='Module 2: Eigenstates', access_level=Module.AccessLevel.PAID, display_order=2)
        self.free_lesson = Lesson.objects.create(module=self.free_mod, title='Intro to NumPy Arrays', text_content='<p>Free intro</p>', access_level=Lesson.AccessLevel.FREE, display_order=1)
        self.paid_lesson = Lesson.objects.create(module=self.paid_mod, title='Matrix Hamiltonian', text_content='<p>Paid quantum matrix lesson</p>', youtube_video_url='https://youtube.com/watch?v=dQw4w9WgXcQ', access_level=Lesson.AccessLevel.PAID, display_order=1)

        self.exercise = Exercise.objects.create(
            course=self.course,
            lesson=self.free_lesson,
            title='Array Shape Check',
            prompt='Which NumPy attribute returns array dimensions?',
            expected_answer_text='shape',
        )

        # Practice quiz with explanations
        self.quiz = Assessment.objects.create(
            course=self.course,
            module=self.free_mod,
            title='Module 1 Quiz',
            assessment_type=Assessment.AssessmentType.PRACTICE_QUIZ,
            access_level=Assessment.AccessLevel.FREE,
            pass_percentage=Decimal('50.00'),
            questions_per_attempt=1,
        )
        self.quiz_q = AssessmentQuestion.objects.create(
            assessment=self.quiz,
            question_format=AssessmentQuestion.QuestionFormat.MCQ,
            pool_tier=1,
            question_text='Which package provides eigh()?',
            marks=Decimal('10.00'),
        )
        self.opt_wrong = QuestionOption.objects.create(question=self.quiz_q, option_text='pandas', is_correct=False, explanation='Pandas handles tabular dataframes, not linear algebra eigen-solvers.', display_order=1)
        self.opt_right = QuestionOption.objects.create(question=self.quiz_q, option_text='numpy.linalg', is_correct=True, explanation='numpy.linalg.eigh solves Hermitian eigenvalue problems.', display_order=2)

        # Paid Final Exam with 3 unique pools and manual grading
        self.final_exam = Assessment.objects.create(
            course=self.course,
            module=self.paid_mod,
            title='Final Quantum Lab Exam',
            assessment_type=Assessment.AssessmentType.FINAL_EXAM,
            access_level=Assessment.AccessLevel.PAID,
            total_marks=Decimal('100.00'),
            pass_percentage=Decimal('60.00'),
            questions_per_attempt=1,
            max_attempts=3,
            requires_manual_review=True,
        )
        self.q_pool1 = AssessmentQuestion.objects.create(assessment=self.final_exam, question_format=AssessmentQuestion.QuestionFormat.PYTHON_CODING, pool_tier=1, question_text='Pool 1: Infinite well eigenvalues', marks=Decimal('100.00'))
        self.q_pool2 = AssessmentQuestion.objects.create(assessment=self.final_exam, question_format=AssessmentQuestion.QuestionFormat.WRITTEN, pool_tier=2, question_text='Pool 2: Derive tunneling probability', marks=Decimal('100.00'))
        self.q_pool3 = AssessmentQuestion.objects.create(assessment=self.final_exam, question_format=AssessmentQuestion.QuestionFormat.PYTHON_CODING, pool_tier=3, question_text='Pool 3: Harmonic oscillator matrix', marks=Decimal('100.00'))

    def test_wishlist_cart_promo_access_code_exam_retakes_manual_grade_and_certificate(self):
        # Paid lesson is blocked before paid unlock
        self.client.force_authenticate(user=self.learner)
        locked = self.client.get(f'/api/v1/lms/lessons/{self.paid_lesson.pk}/')
        self.assertEqual(locked.status_code, status.HTTP_403_FORBIDDEN)

        # 1. Wishlist toggle & move to cart
        wish = self.client.post('/api/v1/lms/wishlist/toggle/', {'course_id': self.course.pk}, format='json')
        self.assertEqual(wish.status_code, status.HTTP_201_CREATED)
        self.assertTrue(wish.json()['is_wishlisted'])

        move = self.client.post(f'/api/v1/lms/wishlist/{self.course.pk}/move-to-cart/')
        self.assertEqual(move.status_code, status.HTTP_200_OK)
        self.assertEqual(move.json()['count'], 1)
        self.assertEqual(move.json()['final_payable_total'], '2000.00')

        # 2. Apply Promo Code (25% off 2000 -> 1500.00)
        promo = PromoCode.objects.create(
            code='QUANTUM25',
            course=self.course,
            discount_percentage=Decimal('25.00'),
            max_uses=5,
            is_active=True,
            valid_until=timezone.now() + timedelta(days=5),
        )
        apply_promo = self.client.post('/api/v1/lms/cart/apply-promo/', {'code': 'quantum25'}, format='json')
        self.assertEqual(apply_promo.status_code, status.HTTP_200_OK)
        self.assertEqual(apply_promo.json()['total_discount'], '500.00')
        self.assertEqual(apply_promo.json()['final_payable_total'], '1500.00')

        # 3. Issue AccessCode as Superuser & Redeem in atomic checkout
        admin_client = APIClient()
        admin_client.force_authenticate(user=self.admin_user)
        issue = admin_client.post(
            f'{self.admin_prefix}lms/access-codes/issue/',
            {'raw_code': 'SECRET-QUANTUM-2026', 'course_id': self.course.pk, 'assigned_email': self.learner.email},
            format='json',
        )
        self.assertEqual(issue.status_code, status.HTTP_201_CREATED)

        redeem = self.client.post(
            '/api/v1/lms/checkout/redeem/',
            {'course_id': self.course.pk, 'access_code': 'SECRET-QUANTUM-2026'},
            format='json',
        )
        self.assertEqual(redeem.status_code, status.HTTP_200_OK)
        self.assertEqual(redeem.json()['access_tier'], 'paid')

        # Check CodeRedemption preserved fee + promo snapshots & incremented promo used_count
        promo.refresh_from_db()
        self.assertEqual(promo.used_count, 1)
        redemption = CodeRedemption.objects.get()
        self.assertEqual(redemption.final_fee_snapshot, Decimal('1500.00'))
        self.assertEqual(redemption.discount_percentage_snapshot, Decimal('25.00'))

        # Paid lesson is now unlocked
        unlocked = self.client.get(f'/api/v1/lms/lessons/{self.paid_lesson.pk}/')
        self.assertEqual(unlocked.status_code, status.HTTP_200_OK)

        # 4. Practice quiz hides answer key on GET and returns explanations on POST
        quiz_get = self.client.get(f'/api/v1/lms/assessments/{self.quiz.pk}/')
        self.assertEqual(quiz_get.status_code, status.HTTP_200_OK)
        self.assertNotIn('is_correct', str(quiz_get.json()))

        quiz_post = self.client.post(
            f'/api/v1/lms/assessments/{self.quiz.pk}/submit/',
            {'answers': [{'question_id': self.quiz_q.pk, 'selected_option_id': self.opt_wrong.pk}]},
            format='json',
        )
        self.assertEqual(quiz_post.status_code, status.HTTP_201_CREATED)
        self.assertFalse(quiz_post.json()['passed'])
        self.assertIn('Linear'.lower(), str(quiz_post.json()['feedback']).lower())

        # 5. Final Exam 3-retake unique question pools + Manual Grading -> 100% completion Certificate
        att1_get = self.client.get(f'/api/v1/lms/assessments/{self.final_exam.pk}/')
        self.assertEqual(att1_get.json()['attempt_number'], 1)
        self.assertEqual(att1_get.json()['questions'][0]['id'], self.q_pool1.pk)

        att1_submit = self.client.post(
            f'/api/v1/lms/assessments/{self.final_exam.pk}/submit/',
            {'answers': [{'question_id': self.q_pool1.pk, 'submitted_code': 'print("attempt 1")'}]},
            format='json',
        )
        self.assertEqual(att1_submit.json()['grading_status'], 'pending_review')

        att2_get = self.client.get(f'/api/v1/lms/assessments/{self.final_exam.pk}/')
        self.assertEqual(att2_get.json()['attempt_number'], 2)
        self.assertEqual(att2_get.json()['questions'][0]['id'], self.q_pool2.pk)
        att2_submit = self.client.post(
            f'/api/v1/lms/assessments/{self.final_exam.pk}/submit/',
            {'answers': [{'question_id': self.q_pool2.pk, 'written_response': 'Derived WKB transmission coefficient.'}]},
            format='json',
        )
        att2_id = att2_submit.json()['attempt_id']

        # Course detail SSR outline exposes published quizzes & exams safely
        course_outline = self.client.get(f'/api/v1/lms/courses/{self.course.slug}/')
        self.assertEqual(course_outline.status_code, status.HTTP_200_OK)
        self.assertGreaterEqual(len(course_outline.json()['assessments']), 2)

        # Admin pending grading list returns attempt details before manual grade
        pending_list = admin_client.get(f'{self.admin_prefix}lms/attempts/?status=pending_review')
        self.assertEqual(pending_list.status_code, status.HTTP_200_OK)
        self.assertTrue(any(item['attempt_id'] == att2_id for item in pending_list.json()['results']))

        # Grade attempt 2 BEFORE 100% lessons/exercises complete -> no certificate yet
        grade_resp = admin_client.post(
            f'{self.admin_prefix}lms/attempts/{att2_id}/grade/',
            {'grades': [{'question_id': self.q_pool2.pk, 'marks_awarded': '92.00', 'reviewer_feedback': 'Clear derivation.'}]},
            format='json',
        )
        self.assertEqual(grade_resp.status_code, status.HTTP_200_OK)
        self.assertTrue(grade_resp.json()['passed'])
        self.assertIsNone(grade_resp.json()['certificate_code'])

        # Complete free lesson, paid lesson, and solve free exercise -> triggers 100% Auto-Certificate!
        self.client.post(f'/api/v1/lms/exercises/{self.exercise.pk}/submit/', {'answer': 'shape'}, format='json')
        self.client.post(f'/api/v1/lms/lessons/{self.free_lesson.pk}/complete/')
        final_complete = self.client.post(f'/api/v1/lms/lessons/{self.paid_lesson.pk}/complete/')
        self.assertEqual(final_complete.json()['course_completion_percentage'], '100.00')
        cert_code = final_complete.json()['certificate_code']
        self.assertIsNotNone(cert_code)

        # Public certificate verification works cleanly
        guest = APIClient()
        verify_resp = guest.get(f'/api/v1/lms/verify/{cert_code}/')
        self.assertEqual(verify_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(verify_resp.json()['overall_percentage'], '92.00')

        # Custom Admin schema auto-discovers core, blog, and lms sequentially
        schema = admin_client.get(f'{self.admin_prefix}schema/').json()['apps']
        self.assertIn('core', schema)
        self.assertIn('blog', schema)
        self.assertIn('lms', schema)
        lms_names = [m['object_name'] for m in schema['lms']]
        self.assertEqual(lms_names[0], 'LMSSiteSettings')
        self.assertIn('PromoCode', lms_names)
        self.assertIn('WishlistItem', lms_names)

        # Sandbox executes safe Python and blocks os/subprocess imports
        ok_exec = self.client.post(
            '/api/v1/lms/playground/execute/',
            {'code': 'x = [i**2 for i in range(4)]\nprint(sum(x))'},
            format='json',
        )
        self.assertEqual(ok_exec.status_code, status.HTTP_200_OK)
        self.assertEqual(ok_exec.json()['stdout'].strip(), '14')

        blocked_exec = self.client.post(
            '/api/v1/lms/playground/execute/',
            {'code': 'import os\nprint(os.listdir("."))'},
            format='json',
        )
        self.assertEqual(blocked_exec.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('Security policy', blocked_exec.json()['stderr'])

        # Lesson Bookmark & Study Notes CRUD + Video Watch Progress
        bm_post = self.client.post(
            f'/api/v1/lms/lessons/{self.free_lesson.pk}/bookmark/',
            {'personal_note': 'Review broadcasting shapes before Module 2.'},
            format='json',
        )
        self.assertEqual(bm_post.status_code, status.HTTP_200_OK)
        self.assertTrue(bm_post.json()['is_bookmarked'])

        vid_prog = self.client.post(
            f'/api/v1/lms/lessons/{self.free_lesson.pk}/video-progress/',
            {'video_watched_seconds': 185},
            format='json',
        )
        self.assertEqual(vid_prog.status_code, status.HTTP_200_OK)
        self.assertEqual(vid_prog.json()['video_watched_seconds'], 185)

        lesson_get = self.client.get(f'/api/v1/lms/lessons/{self.free_lesson.pk}/')
        self.assertTrue(lesson_get.json()['is_bookmarked'])
        self.assertEqual(lesson_get.json()['video_watched_seconds'], 185)

        bm_del = self.client.delete(f'/api/v1/lms/lessons/{self.free_lesson.pk}/bookmark/')
        self.assertFalse(bm_del.json()['is_bookmarked'])

        # 6. Course detail exposes completed_lesson_ids, solved_exercise_ids, assessment_summaries & certificate_code
        detail_after = self.client.get(f'/api/v1/lms/courses/{self.course.slug}/').json()
        self.assertIn(self.free_lesson.pk, detail_after['completed_lesson_ids'])
        self.assertIn(self.paid_lesson.pk, detail_after['completed_lesson_ids'])
        self.assertIn(self.exercise.pk, detail_after['solved_exercise_ids'])
        self.assertEqual(detail_after['certificate_code'], cert_code)
        self.assertIn(str(self.final_exam.pk), detail_after['assessment_summaries'])

        # 7. Python coding exercise with test_assertions_code runs inside sandbox
        coding_ex = Exercise.objects.create(
            course=self.course,
            module=self.free_mod,
            title='Write Kinetic Energy Function',
            prompt='Define ke(m, v) returning 0.5 * m * v**2',
            exercise_type=Exercise.ExerciseType.PYTHON_PROBLEM,
            code_template='def ke(m, v):\n    pass\n',
            test_assertions_code='assert abs(ke(2, 3) - 9.0) < 1e-6\nprint("PASS_KE")',
        )
        fail_sub = self.client.post(
            f'/api/v1/lms/exercises/{coding_ex.pk}/submit/',
            {'answer': 'def ke(m, v):\n    return 0'},
            format='json',
        )
        self.assertEqual(fail_sub.status_code, status.HTTP_200_OK)
        self.assertFalse(fail_sub.json()['is_solved'])

        pass_sub = self.client.post(
            f'/api/v1/lms/exercises/{coding_ex.pk}/submit/',
            {'answer': 'def ke(m, v):\n    return 0.5 * m * (v ** 2)'},
            format='json',
        )
        self.assertEqual(pass_sub.status_code, status.HTTP_200_OK)
        self.assertTrue(pass_sub.json()['is_solved'])
        self.assertIn('PASS_KE', pass_sub.json()['stdout'])

        # 8. Admin live code runner inside grading console & coding question auto-assertion trace
        self.q_pool3.test_assertions_code = 'assert energy(1) == 1\nprint("E1_OK")'
        self.q_pool3.save(update_fields=['test_assertions_code'])
        att3_get = self.client.get(f'/api/v1/lms/assessments/{self.final_exam.pk}/')
        self.assertIsNotNone(att3_get.json()['expires_at'])
        att3_submit = self.client.post(
            f'/api/v1/lms/assessments/{self.final_exam.pk}/submit/',
            {'answers': [{'question_id': self.q_pool3.pk, 'submitted_code': 'def energy(n): return n**2'}]},
            format='json',
        )
        self.assertEqual(att3_submit.status_code, status.HTTP_201_CREATED)
        att3_id = att3_submit.json()['attempt_id']

        pending_with_trace = admin_client.get(f'{self.admin_prefix}lms/attempts/?status=pending_review').json()['results']
        att3_item = next(item for item in pending_with_trace if item['attempt_id'] == att3_id)
        self.assertTrue(att3_item['answers'][0]['is_correct'])
        self.assertIn('[AUTO-TEST PASS]', att3_item['answers'][0]['execution_output'])

        live_run = admin_client.post(
            f'{self.admin_prefix}lms/run-code/',
            {'code': 'def energy(n): return n**2', 'test_assertions_code': 'assert energy(2) == 4\nprint("LIVE_OK")'},
            format='json',
        )
        self.assertEqual(live_run.status_code, status.HTTP_200_OK)
        self.assertTrue(live_run.json()['ok'])
        self.assertIn('LIVE_OK', live_run.json()['stdout'])

    def test_guest_w3schools_free_lesson_access_and_paid_tier_lock(self):
        anon = APIClient()
        # Guests can read FREE lessons without authentication (W3Schools-style)
        free_resp = anon.get(f'/api/v1/lms/lessons/{self.free_lesson.pk}/')
        self.assertEqual(free_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(free_resp.json()['title'], self.free_lesson.title)

        # Guests are still blocked on PAID lessons and tests
        paid_resp = anon.get(f'/api/v1/lms/lessons/{self.paid_lesson.pk}/')
        self.assertEqual(paid_resp.status_code, status.HTTP_403_FORBIDDEN)
        self.assertTrue(paid_resp.json()['locked'])
        self.assertTrue(paid_resp.json()['requires_login'])

        quiz_anon = anon.get(f'/api/v1/lms/assessments/{self.quiz.pk}/')
        self.assertEqual(quiz_anon.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_retake_excludes_previously_answered_questions_when_same_pool_tier(self):
        Enrollment.objects.update_or_create(
            user=self.learner,
            course=self.course,
            defaults={'access_tier': Enrollment.AccessTier.PAID, 'status': Enrollment.Status.ACTIVE},
        )
        login_resp = self.client.post(
            '/api/v1/auth/login/',
            {'identifier': self.learner.email, 'password': 'StrongPassword123!', 'portal': 'lms'},
            format='json',
        )
        self.assertEqual(login_resp.status_code, status.HTTP_200_OK)

        assm = Assessment.objects.create(
            course=self.course,
            title='Default Pool Tier Retake Check',
            assessment_type=Assessment.AssessmentType.MODULE_EXAM,
            access_level='paid',
            total_marks=Decimal('10.00'),
            pass_percentage=Decimal('50.00'),
            max_attempts=2,
            questions_per_attempt=1,
            requires_manual_review=True,
        )
        q1 = AssessmentQuestion.objects.create(
            assessment=assm, question_text='Q1 same tier', question_format='written', pool_tier=1, marks=Decimal('10.00')
        )
        q2 = AssessmentQuestion.objects.create(
            assessment=assm, question_text='Q2 same tier', question_format='written', pool_tier=1, marks=Decimal('10.00')
        )

        a1_resp = self.client.get(f'/api/v1/lms/assessments/{assm.pk}/')
        self.assertEqual(a1_resp.status_code, status.HTTP_200_OK)
        first_qid = a1_resp.json()['questions'][0]['id']
        self.assertIn(first_qid, (q1.pk, q2.pk))
        submit_resp = self.client.post(
            f'/api/v1/lms/assessments/{assm.pk}/submit/',
            {'answers': [{'question_id': first_qid, 'written_response': 'First answer'}]},
            format='json',
        )
        self.assertEqual(submit_resp.status_code, status.HTTP_201_CREATED)

        a2_resp = self.client.get(f'/api/v1/lms/assessments/{assm.pk}/')
        self.assertEqual(a2_resp.status_code, status.HTTP_200_OK)
        second_qid = a2_resp.json()['questions'][0]['id']
        self.assertNotEqual(second_qid, first_qid)
