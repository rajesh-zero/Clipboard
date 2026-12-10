import {
  ConflictError,
  ForbiddenError,
  UnauthorizedError,
  BadRequestError,
} from '../utils/errors.js';
import {
  hashPasscode,
  signSessionToken,
  verifyPasscode,
} from '../utils/crypto.js';
import {
  isValidEmail,
  isValidPasscode,
  normalizeEmail,
} from '../utils/validation.js';

function sanitizeUser(userRow) {
  return {
    id: userRow.id,
    email: userRow.email,
    displayName: userRow.display_name || null,
    autoParseLinks: Boolean(userRow.auto_parse_links),
    showComposerByDefault: Boolean(userRow.show_composer_by_default),
    createdAt: userRow.created_at,
  };
}

export function createAuthService({ config, userRepository }) {
  function issueToken(user) {
    return signSessionToken(
      { sub: user.id, email: user.email },
      config.auth.jwtSecret,
      config.auth.jwtExpiresIn
    );
  }

  function validateCredentials(email, passcode) {
    const normalizedEmail = normalizeEmail(email);
    const trimmedPasscode = String(passcode ?? '').trim();

    if (!isValidEmail(normalizedEmail)) {
      throw new BadRequestError('Please enter a valid email address.', 'INVALID_EMAIL');
    }
    if (!isValidPasscode(trimmedPasscode)) {
      throw new BadRequestError('Access code must be exactly 6 digits.', 'INVALID_PASSCODE');
    }

    return { email: normalizedEmail, passcode: trimmedPasscode };
  }

  async function continueAuth({ email, passcode }) {
    const creds = validateCredentials(email, passcode);
    const existing = await userRepository.findByEmail(creds.email);

    if (existing) {
      const ok = await verifyPasscode(creds.passcode, existing.passcode_hash);
      if (!ok) {
        throw new UnauthorizedError('Invalid email or 6-digit access code.', 'INVALID_CREDENTIALS');
      }
      return {
        user: sanitizeUser(existing),
        isNewUser: false,
        sessionToken: issueToken(existing),
      };
    }

    if (!config.auth.allowRegistration) {
      throw new ForbiddenError('New registrations are currently disabled.', 'REGISTRATION_DISABLED');
    }

    const passcodeHash = await hashPasscode(creds.passcode);
    const created = await userRepository.createWithDefaultList({
      email: creds.email,
      passcodeHash,
      displayName: creds.email.split('@')[0].slice(0, 60),
    });

    return {
      user: sanitizeUser(created),
      isNewUser: true,
      sessionToken: issueToken(created),
    };
  }

  async function login({ email, passcode }) {
    const creds = validateCredentials(email, passcode);
    const existing = await userRepository.findByEmail(creds.email);
    if (!existing) {
      throw new UnauthorizedError('Invalid email or 6-digit access code.', 'INVALID_CREDENTIALS');
    }

    const ok = await verifyPasscode(creds.passcode, existing.passcode_hash);
    if (!ok) {
      throw new UnauthorizedError('Invalid email or 6-digit access code.', 'INVALID_CREDENTIALS');
    }

    return {
      user: sanitizeUser(existing),
      sessionToken: issueToken(existing),
    };
  }

  async function register({ email, passcode, displayName }) {
    if (!config.auth.allowRegistration) {
      throw new ForbiddenError('New registrations are currently disabled.', 'REGISTRATION_DISABLED');
    }

    const creds = validateCredentials(email, passcode);
    const existing = await userRepository.findByEmail(creds.email);
    if (existing) {
      throw new ConflictError('An account with this email already exists.', 'EMAIL_EXISTS');
    }

    const passcodeHash = await hashPasscode(creds.passcode);
    const cleanName = displayName
      ? String(displayName).trim().slice(0, 120)
      : creds.email.split('@')[0].slice(0, 60);

    const created = await userRepository.createWithDefaultList({
      email: creds.email,
      passcodeHash,
      displayName: cleanName,
    });

    return {
      user: sanitizeUser(created),
      sessionToken: issueToken(created),
    };
  }

  async function getCurrentUser(userId) {
    const user = await userRepository.findById(userId);
    if (!user) {
      throw new UnauthorizedError('Account not found', 'INVALID_SESSION');
    }
    return sanitizeUser(user);
  }

  async function changePasscode(userId, { currentPasscode, newPasscode }) {
    const current = String(currentPasscode ?? '').trim();
    const nextCode = String(newPasscode ?? '').trim();

    if (!isValidPasscode(current) || !isValidPasscode(nextCode)) {
      throw new BadRequestError('Passcodes must be exactly 6 digits.', 'INVALID_PASSCODE');
    }

    const user = await userRepository.findById(userId);
    if (!user) {
      throw new UnauthorizedError('Account not found', 'INVALID_SESSION');
    }

    const matches = await verifyPasscode(current, user.passcode_hash);
    if (!matches) {
      throw new UnauthorizedError('Current 6-digit code is incorrect.', 'INVALID_CREDENTIALS');
    }

    const newHash = await hashPasscode(nextCode);
    await userRepository.updatePasscode(userId, newHash);
    return sanitizeUser(user);
  }

  async function updatePreferences(userId, { displayName, autoParseLinks, showComposerByDefault }) {
    const cleanName =
      displayName !== undefined ? String(displayName ?? '').trim().slice(0, 120) : undefined;
    const updated = await userRepository.updatePreferences(userId, {
      displayName: cleanName,
      autoParseLinks,
      showComposerByDefault,
    });
    return sanitizeUser(updated);
  }

  return {
    continueAuth,
    login,
    register,
    getCurrentUser,
    changePasscode,
    updatePreferences,
  };
}
