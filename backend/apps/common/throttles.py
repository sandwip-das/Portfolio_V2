from rest_framework.throttling import AnonRateThrottle, UserRateThrottle


class AuthRateThrottle(AnonRateThrottle):
    scope = 'auth'


class OTPRateThrottle(AnonRateThrottle):
    scope = 'otp'


class PublicFormRateThrottle(AnonRateThrottle):
    scope = 'public_form'


class AuthenticatedActionThrottle(UserRateThrottle):
    scope = 'user_action'
