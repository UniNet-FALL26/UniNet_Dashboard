import axios from 'axios';
import type { ApiErrorResponse } from '../types/auth.ts';
import type { Specialization } from '../types/specialization.ts';
import type {
  ProjectVerificationDetailResponse,
  TransactionResponse,
} from '../types/admin-project-verifications.ts';
import {
  BackendProjectStatus,
  ProjectVerificationStatus,
  VerificationBookingStatus,
  VerificationPaymentStatus,
} from '../types/admin-project-verifications.ts';

export const MAX_ASSESSOR_SPECIALIZATIONS = 30;
export const UNCERTAIN_RESULT_MESSAGE =
  'Chưa xác định được kết quả. Vui lòng tải lại chi tiết trước khi thử lại.';

export const BOOKING_REVIEW_DIAGNOSTIC_CODES = new Set<string>([
  'LATE_PAYMENT_REVIEW_REQUIRED',
  'BOOKING_PAYMENT_REVIEW_REQUIRED',
]);

export const PAYMENT_DIAGNOSTIC_LABELS: Record<string, string> = {
  LATE_PAYMENT_REVIEW_REQUIRED:
    'Đã nhận tiền nhưng cần Admin xử lý lịch.',
  BOOKING_PAYMENT_REVIEW_REQUIRED:
    'Đã nhận tiền nhưng cần Admin xử lý lịch.',
  DUPLICATE_PAYMENT_REVIEW_REQUIRED:
    'Thanh toán trùng, đang xử lý hoàn tiền.',
  PARTIAL_PAYMENT_PENDING:
    'Đã thanh toán một phần.',
  PARTIAL_PAYMENT_REVIEW_REQUIRED:
    'Giao dịch thiếu cũ cần đối soát.',
  CLOSED_PAYMENT_REFUND_REQUIRED:
    'Link đã đóng, đang xử lý hoàn tiền.',
  PROVIDER_PAYMENT_CLOSED:
    'Lệnh thanh toán đã đóng và chưa ghi nhận tiền.',
  CLOSED_PAYMENT_RECONCILIATION_REQUIRED:
    'Cần xác nhận số tiền thực nhận.',
  PAYMENT_DATA_MISMATCH:
    'Dữ liệu thanh toán không khớp, cần đối soát.',
  PAYMENT_RECONCILIATION_REQUIRED:
    'Cần xử lý giao dịch trước khi đổi lịch.',
  PAYMENT_PENDING:
    'Cần xử lý giao dịch trước khi đổi lịch.',
  BOOKING_ALREADY_PAID:
    'Đã thanh toán, không thể đổi lịch.',
  VERIFICATION_ALREADY_PAID:
    'Đã thanh toán, không thể đổi lịch.',
  VERIFICATION_LOCKED:
    'Hồ sơ đã được phân công hoặc khóa chỉnh sửa.',
  MEETING_SLOT_UNAVAILABLE:
    'Lịch không còn khả dụng, vui lòng chọn lịch khác.',
  PROVIDER_REJECTED:
    'PayOS từ chối yêu cầu đối soát.',
  PROVIDER_STATUS_UNKNOWN:
    'Chưa xác minh được trạng thái với PayOS.',
  INVALID_PROVIDER_SIGNATURE:
    'Không xác thực được chữ ký phản hồi từ PayOS.',
  INVALID_PROVIDER_RESPONSE:
    'Phản hồi từ PayOS không đủ dữ liệu hoặc không hợp lệ.',
};

export function translatePaymentDiagnostic(
  code?: string | null,
  operation: 'reconcile' | 'payment' = 'reconcile'
): string | null {
  if (!code || !code.trim()) return null;
  const normalized = code.trim();
  if (PAYMENT_DIAGNOSTIC_LABELS[normalized]) {
    return PAYMENT_DIAGNOSTIC_LABELS[normalized];
  }
  if (/^[A-Z0-9_]+$/.test(normalized)) {
    return operation === 'reconcile'
      ? `Chưa xác định được chi tiết đối soát thanh toán (Mã kỹ thuật: ${normalized}).`
      : `Giao dịch có chẩn đoán cần kiểm tra (Mã kỹ thuật: ${normalized}).`;
  }
  return normalized;
}

export const SAVE_FAILED_FALLBACK_MESSAGE =
  'Không lưu được thay đổi. Vui lòng thử lại.';

export const SPECIALIZATION_ERROR_MESSAGES = {
  SPECIALIZATION_IN_USE:
    'Không thể ngưng hoạt động chuyên ngành vì chuyên ngành này có thẩm định viên hoặc có dự án đã được phân công thẩm định viên.',
  SPECIALIZATION_CONFLICT:
    'Dữ liệu vừa được cập nhật. Vui lòng tải lại danh sách và thử lại.',
  CONCURRENT_MODIFICATION:
    'Dữ liệu vừa được cập nhật. Vui lòng tải lại danh sách và thử lại.',
  SPECIALIZATION_NOT_FOUND:
    'Không tìm thấy chuyên ngành. Vui lòng tải lại danh sách.',
  SPECIALIZATION_CODE_EXISTS:
    'Mã chuyên ngành đã tồn tại. Vui lòng nhập mã khác.',
  INVALID_SPECIALIZATION_CATALOG:
    'Mã chuyên ngành phải có từ 1 đến 100 ký tự, chỉ gồm chữ cái A–Z, chữ số và dấu gạch dưới. Tên chuyên ngành phải có từ 1 đến 255 ký tự.',
  INVALID_SPECIALIZATION_ASSESSOR:
    'Vui lòng chọn tối đa 30 chuyên ngành đang hoạt động.',
  INVALID_SPECIALIZATION_PROJECT:
    'Vui lòng chọn một chuyên ngành đang hoạt động.',
  SPECIALIZATION_REQUIRED:
    'Vui lòng chọn chuyên ngành cho dự án.',
  SPECIALIZATION_INACTIVE:
    'Chuyên ngành của dự án đã ngưng hoạt động.',
  SPECIALIZATION_LOCKED:
    'Không thể đổi chuyên ngành sau khi dự án đã có yêu cầu thẩm định.',
  ASSESSOR_NOT_FOUND:
    'Không tìm thấy hồ sơ thẩm định viên.',
  PROJECT_NOT_FOUND:
    'Không tìm thấy dự án.',
  INVALID_PAGINATION:
    'Số trang phải lớn hơn 0 và số bản ghi mỗi trang phải từ 1 đến 100.',
  ASSIGNMENT_NOT_FOUND:
    'Không tìm thấy lượt phân công thẩm định.',
  UNAUTHORIZED:
    'Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.',
  FORBIDDEN:
    'Bạn không có quyền thực hiện thao tác này.',
} as const;

function logTechnicalApiError(
  context: string,
  status?: number,
  code?: string,
  rawMessage?: string
): void {
  if (status !== undefined || code || rawMessage) {
    console.error('[UniNet API Error]', {
      context,
      status,
      code: code || undefined,
      message: rawMessage || undefined,
    });
  }
}

function isNetworkTimeoutOrServerError(error: unknown): boolean {
  if (!axios.isAxiosError(error)) {
    return false;
  }
  const status = error.response?.status;
  if (status !== undefined && status >= 500) {
    return true;
  }
  if (
    error.code === 'ECONNABORTED' ||
    error.code === 'ERR_NETWORK' ||
    error.message.toLowerCase().includes('timeout') ||
    error.message === 'Network Error' ||
    !error.response
  ) {
    return true;
  }
  return false;
}

function extractApiErrorBody(error: unknown): ApiErrorResponse | undefined {
  if (!axios.isAxiosError(error)) return undefined;
  const data = error.response?.data;
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    return data as ApiErrorResponse;
  }
  return undefined;
}

function hasValidationFieldError(
  errors: Record<string, string[]> | undefined,
  fieldName: string
): boolean {
  if (!errors || typeof errors !== 'object') return false;
  const target = fieldName.toLowerCase();
  return Object.keys(errors).some((key) => key.toLowerCase() === target);
}

export interface ParsedMutationError {
  message: string;
  code?: string;
  status?: number;
  isConflict: boolean;
  isNotFound?: boolean;
  isInUse?: boolean;
  isUncertain: boolean;
  isInvalidReason: boolean;
  isAuthError: boolean;
}

export function parseSpecializationCatalogError(
  error: unknown,
  operation: 'load' | 'create' | 'update' | 'deactivate' | 'activate' = 'update'
): ParsedMutationError {
  const isSave = operation !== 'load';
  const fallbackMessage = isSave
    ? SAVE_FAILED_FALLBACK_MESSAGE
    : 'Không thể tải danh mục chuyên ngành. Vui lòng thử lại.';

  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    const body = extractApiErrorBody(error);
    const code = typeof body?.code === 'string' ? body.code.trim() : '';
    const rawMessage = typeof body?.message === 'string' ? body.message.trim() : '';

    logTechnicalApiError(`specialization-catalog:${operation}`, status, code, rawMessage || error.message);

    if (code === 'UNAUTHORIZED' || status === 401) {
      return {
        message: SPECIALIZATION_ERROR_MESSAGES.UNAUTHORIZED,
        code: code || undefined,
        status,
        isConflict: false,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: true,
      };
    }

    if (code === 'FORBIDDEN' || status === 403) {
      return {
        message: SPECIALIZATION_ERROR_MESSAGES.FORBIDDEN,
        code: code || undefined,
        status,
        isConflict: false,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: true,
      };
    }

    if (code === 'SPECIALIZATION_IN_USE') {
      return {
        message: SPECIALIZATION_ERROR_MESSAGES.SPECIALIZATION_IN_USE,
        code,
        status,
        isConflict: false,
        isInUse: true,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: false,
      };
    }

    if (code === 'SPECIALIZATION_CONFLICT' || code === 'CONCURRENT_MODIFICATION') {
      return {
        message: SPECIALIZATION_ERROR_MESSAGES.SPECIALIZATION_CONFLICT,
        code,
        status,
        isConflict: true,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: false,
      };
    }

    if (code === 'SPECIALIZATION_NOT_FOUND') {
      return {
        message: SPECIALIZATION_ERROR_MESSAGES.SPECIALIZATION_NOT_FOUND,
        code,
        status,
        isConflict: false,
        isNotFound: true,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: false,
      };
    }

    if (code === 'SPECIALIZATION_CODE_EXISTS') {
      return {
        message: SPECIALIZATION_ERROR_MESSAGES.SPECIALIZATION_CODE_EXISTS,
        code,
        status,
        isConflict: false,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: false,
      };
    }

    if (code === 'INVALID_SPECIALIZATION') {
      return {
        message: SPECIALIZATION_ERROR_MESSAGES.INVALID_SPECIALIZATION_CATALOG,
        code,
        status,
        isConflict: false,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: false,
      };
    }

    if (code === 'INVALID_PAGINATION') {
      return {
        message: SPECIALIZATION_ERROR_MESSAGES.INVALID_PAGINATION,
        code,
        status,
        isConflict: false,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: false,
      };
    }

    // Fallback theo HTTP status khi thiếu mã
    if (status === 404) {
      return {
        message: SPECIALIZATION_ERROR_MESSAGES.SPECIALIZATION_NOT_FOUND,
        code: code || undefined,
        status,
        isConflict: false,
        isNotFound: true,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: false,
      };
    }

    if (status === 409) {
      if (operation === 'deactivate') {
        return {
          message: SPECIALIZATION_ERROR_MESSAGES.SPECIALIZATION_CONFLICT,
          code: code || undefined,
          status,
          isConflict: true,
          isUncertain: false,
          isInvalidReason: false,
          isAuthError: false,
        };
      }
      return {
        message: SPECIALIZATION_ERROR_MESSAGES.SPECIALIZATION_CONFLICT,
        code: code || undefined,
        status,
        isConflict: true,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: false,
      };
    }

    if (status === 400) {
      return {
        message: SPECIALIZATION_ERROR_MESSAGES.INVALID_SPECIALIZATION_CATALOG,
        code: code || undefined,
        status,
        isConflict: false,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: false,
      };
    }
  } else if (error instanceof Error) {
    logTechnicalApiError(`specialization-catalog:${operation}`, undefined, undefined, error.message);
  }

  return {
    message: fallbackMessage,
    isConflict: false,
    isUncertain: false,
    isInvalidReason: false,
    isAuthError: false,
  };
}

export function parseProjectSpecializationError(
  error: unknown,
  operation: 'load' | 'save' = 'save'
): ParsedMutationError {
  const fallbackMessage =
    operation === 'save'
      ? SAVE_FAILED_FALLBACK_MESSAGE
      : 'Không thể tải danh mục chuyên ngành. Vui lòng thử lại.';

  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    const body = extractApiErrorBody(error);
    const code = typeof body?.code === 'string' ? body.code.trim() : '';
    const rawMessage = typeof body?.message === 'string' ? body.message.trim() : '';

    logTechnicalApiError(`project-specialization:${operation}`, status, code, rawMessage || error.message);

    if (code === 'UNAUTHORIZED' || status === 401) {
      return {
        message: SPECIALIZATION_ERROR_MESSAGES.UNAUTHORIZED,
        code: code || undefined,
        status,
        isConflict: false,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: true,
      };
    }

    if (code === 'FORBIDDEN' || status === 403) {
      return {
        message: SPECIALIZATION_ERROR_MESSAGES.FORBIDDEN,
        code: code || undefined,
        status,
        isConflict: false,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: true,
      };
    }

    if (code === 'PROJECT_NOT_FOUND') {
      return {
        message: SPECIALIZATION_ERROR_MESSAGES.PROJECT_NOT_FOUND,
        code,
        status,
        isConflict: false,
        isNotFound: true,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: false,
      };
    }

    if (code === 'SPECIALIZATION_NOT_FOUND') {
      return {
        message: SPECIALIZATION_ERROR_MESSAGES.SPECIALIZATION_NOT_FOUND,
        code,
        status,
        isConflict: false,
        isNotFound: true,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: false,
      };
    }

    if (code === 'SPECIALIZATION_REQUIRED') {
      return {
        message: SPECIALIZATION_ERROR_MESSAGES.SPECIALIZATION_REQUIRED,
        code,
        status,
        isConflict: false,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: false,
      };
    }

    if (code === 'SPECIALIZATION_INACTIVE') {
      return {
        message: SPECIALIZATION_ERROR_MESSAGES.SPECIALIZATION_INACTIVE,
        code,
        status,
        isConflict: true,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: false,
      };
    }

    if (
      code === 'SPECIALIZATION_LOCKED' ||
      rawMessage.toLowerCase().includes('specialization cannot change after a verification request exists')
    ) {
      return {
        message: SPECIALIZATION_ERROR_MESSAGES.SPECIALIZATION_LOCKED,
        code: code || undefined,
        status,
        isConflict: true,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: false,
      };
    }

    if (code === 'SPECIALIZATION_CONFLICT' || code === 'CONCURRENT_MODIFICATION') {
      return {
        message: SPECIALIZATION_ERROR_MESSAGES.SPECIALIZATION_CONFLICT,
        code,
        status,
        isConflict: true,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: false,
      };
    }

    if (code === 'INVALID_SPECIALIZATION') {
      return {
        message: SPECIALIZATION_ERROR_MESSAGES.INVALID_SPECIALIZATION_PROJECT,
        code,
        status,
        isConflict: false,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: false,
      };
    }

    // Fallback theo HTTP status khi thiếu mã
    if (status === 404) {
      return {
        message: SPECIALIZATION_ERROR_MESSAGES.PROJECT_NOT_FOUND,
        code: code || undefined,
        status,
        isConflict: false,
        isNotFound: true,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: false,
      };
    }

    if (status === 400) {
      return {
        message: SPECIALIZATION_ERROR_MESSAGES.INVALID_SPECIALIZATION_PROJECT,
        code: code || undefined,
        status,
        isConflict: false,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: false,
      };
    }

    if (status === 409) {
      return {
        message: SPECIALIZATION_ERROR_MESSAGES.SPECIALIZATION_CONFLICT,
        code: code || undefined,
        status,
        isConflict: true,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: false,
      };
    }
  } else if (error instanceof Error) {
    logTechnicalApiError(`project-specialization:${operation}`, undefined, undefined, error.message);
  }

  return {
    message: fallbackMessage,
    isConflict: false,
    isUncertain: false,
    isInvalidReason: false,
    isAuthError: false,
  };
}

export function parseAssignmentDetailError(error: unknown): ParsedMutationError {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    const body = extractApiErrorBody(error);
    const code = typeof body?.code === 'string' ? body.code.trim() : '';
    const rawMessage = typeof body?.message === 'string' ? body.message.trim() : '';

    logTechnicalApiError('assignment-detail:load', status, code, rawMessage || error.message);

    if (code === 'UNAUTHORIZED' || status === 401) {
      return {
        message: SPECIALIZATION_ERROR_MESSAGES.UNAUTHORIZED,
        code: code || undefined,
        status,
        isConflict: false,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: true,
      };
    }

    if (code === 'FORBIDDEN' || status === 403) {
      return {
        message: SPECIALIZATION_ERROR_MESSAGES.FORBIDDEN,
        code: code || undefined,
        status,
        isConflict: false,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: true,
      };
    }

    if (code === 'ASSIGNMENT_NOT_FOUND' || status === 404) {
      return {
        message: SPECIALIZATION_ERROR_MESSAGES.ASSIGNMENT_NOT_FOUND,
        code: code || undefined,
        status,
        isConflict: false,
        isNotFound: true,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: false,
      };
    }

    if (code === 'INVALID_PAGINATION') {
      return {
        message: SPECIALIZATION_ERROR_MESSAGES.INVALID_PAGINATION,
        code,
        status,
        isConflict: false,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: false,
      };
    }
  } else if (error instanceof Error) {
    logTechnicalApiError('assignment-detail:load', undefined, undefined, error.message);
  }

  return {
    message: 'Không thể tải thêm chi tiết cho phân công này.',
    isConflict: false,
    isUncertain: false,
    isInvalidReason: false,
    isAuthError: false,
  };
}

export function parseAssessorSpecializationError(
  error: unknown
): ParsedMutationError {
  if (isNetworkTimeoutOrServerError(error)) {
    if (axios.isAxiosError(error)) {
      logTechnicalApiError('assessor-specialization', error.response?.status, undefined, error.message);
    }
    return {
      message: UNCERTAIN_RESULT_MESSAGE,
      isConflict: false,
      isUncertain: true,
      isInvalidReason: false,
      isAuthError: false,
    };
  }

  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    const body = extractApiErrorBody(error);
    const code = body?.code?.trim() || '';
    const rawMessage = typeof body?.message === 'string' ? body.message.trim() : '';

    logTechnicalApiError('assessor-specialization', status, code, rawMessage || error.message);

    if (status === 401 || code === 'UNAUTHORIZED') {
      return {
        message: SPECIALIZATION_ERROR_MESSAGES.UNAUTHORIZED,
        code: code || undefined,
        status,
        isConflict: false,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: true,
      };
    }

    if (status === 403 || code === 'FORBIDDEN') {
      return {
        message: SPECIALIZATION_ERROR_MESSAGES.FORBIDDEN,
        code: code || undefined,
        status,
        isConflict: false,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: true,
      };
    }

    if (
      code === 'INVALID_SPECIALIZATION' ||
      (status === 400 &&
        (hasValidationFieldError(body?.errors, 'specializationIds') ||
          Boolean(body?.errors && Object.keys(body.errors).length > 0)))
    ) {
      return {
        message: SPECIALIZATION_ERROR_MESSAGES.INVALID_SPECIALIZATION_ASSESSOR,
        code: code || undefined,
        status,
        isConflict: false,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: false,
      };
    }

    if (code === 'SPECIALIZATION_INACTIVE') {
      return {
        message: SPECIALIZATION_ERROR_MESSAGES.SPECIALIZATION_INACTIVE,
        code,
        status,
        isConflict: true,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: false,
      };
    }

    if (code === 'SPECIALIZATION_NOT_FOUND') {
      return {
        message: SPECIALIZATION_ERROR_MESSAGES.SPECIALIZATION_NOT_FOUND,
        code,
        status,
        isConflict: false,
        isNotFound: true,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: false,
      };
    }

    if (status === 404 || code === 'ASSESSOR_NOT_FOUND') {
      return {
        message: SPECIALIZATION_ERROR_MESSAGES.ASSESSOR_NOT_FOUND,
        code: code || undefined,
        status,
        isConflict: false,
        isNotFound: true,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: false,
      };
    }

    if (
      status === 409 ||
      code === 'SPECIALIZATION_CONFLICT' ||
      code === 'CONCURRENT_MODIFICATION'
    ) {
      return {
        message: SPECIALIZATION_ERROR_MESSAGES.SPECIALIZATION_CONFLICT,
        code: code || undefined,
        status,
        isConflict: true,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: false,
      };
    }
  } else if (error instanceof Error) {
    logTechnicalApiError('assessor-specialization', undefined, undefined, error.message);
  }

  return {
    message: SAVE_FAILED_FALLBACK_MESSAGE,
    isConflict: false,
    isUncertain: false,
    isInvalidReason: false,
    isAuthError: false,
  };
}

const VERIFICATION_PAYMENT_ERROR_MAP: Record<string, string> = {
  UNAUTHORIZED: 'Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.',
  FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.',
  TRANSACTION_NOT_FOUND: 'Không tìm thấy giao dịch của hồ sơ này.',
  UNSUPPORTED_PAYMENT_PROVIDER:
    'Giao dịch này không hỗ trợ đối soát qua nhà cung cấp hiện tại.',
  PAYMENT_DATA_MISMATCH:
    'Thông tin giao dịch chưa khớp hoặc PayOS chưa xác nhận đủ tiền.',
  PAYMENT_ASSOCIATION_MISMATCH:
    'Giao dịch không khớp người yêu cầu hoặc gói thẩm định.',
  PAYMENT_CONFLICT:
    'Giao dịch vừa thay đổi. Vui lòng tải lại trước khi đối soát lại.',
  INVALID_REASON: 'Nhập lý do khôi phục từ 1 đến 2000 ký tự.',
  VERIFICATION_NOT_FOUND: 'Không tìm thấy hồ sơ thẩm định.',
  PAYMENT_NOT_FOUND: 'Giao dịch không thuộc hồ sơ thẩm định này.',
  BOOKING_RECOVERY_NOT_ALLOWED:
    'Lịch không đủ điều kiện khôi phục. Kiểm tra giờ họp, phân công và báo cáo.',
  PAYMENT_NOT_RECOVERABLE:
    'Cần đúng một giao dịch thành công đang chờ xử lý lịch và không có hoàn tiền đang chờ hoặc đã hoàn tất.',
  BOOKING_CAPACITY_UNAVAILABLE: 'Khung giờ họp ban đầu đã hết chỗ.',
  PROJECT_NOT_COMPLETED:
    'Chỉ dự án đã hoàn thành mới đủ điều kiện thẩm định.',
  VERIFICATION_CONFLICT:
    'Hồ sơ vừa thay đổi. Vui lòng tải lại trước khi thử lại.',
  VERIFICATION_COMMISSION_SNAPSHOT_MISSING:
    'Giao dịch lịch sử chưa có thông tin hoa hồng. Vui lòng liên hệ bộ phận kế toán để đối soát.',
};

export function parseVerificationPaymentError(
  error: unknown,
  operation: 'reconcile' | 'recover'
): ParsedMutationError {
  if (isNetworkTimeoutOrServerError(error)) {
    return {
      message: UNCERTAIN_RESULT_MESSAGE,
      isConflict: false,
      isUncertain: true,
      isInvalidReason: false,
      isAuthError: false,
    };
  }

  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    const body = extractApiErrorBody(error);
    const code = body?.code?.trim() || '';

    if (status === 401 || code === 'UNAUTHORIZED') {
      return {
        message: VERIFICATION_PAYMENT_ERROR_MAP.UNAUTHORIZED,
        isConflict: false,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: true,
      };
    }

    if (status === 403 || code === 'FORBIDDEN') {
      return {
        message: VERIFICATION_PAYMENT_ERROR_MAP.FORBIDDEN,
        isConflict: false,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: true,
      };
    }

    if (
      code === 'INVALID_REASON' ||
      (status === 400 && hasValidationFieldError(body?.errors, 'reason'))
    ) {
      return {
        message: VERIFICATION_PAYMENT_ERROR_MAP.INVALID_REASON,
        isConflict: false,
        isUncertain: false,
        isInvalidReason: true,
        isAuthError: false,
      };
    }

    if (code && VERIFICATION_PAYMENT_ERROR_MAP[code]) {
      return {
        message: VERIFICATION_PAYMENT_ERROR_MAP[code],
        isConflict: status === 409,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: false,
      };
    }

    if (status === 400 && body?.errors) {
      const firstErr = Object.values(body.errors).flat()[0];
      if (firstErr) {
        return {
          message: firstErr,
          isConflict: false,
          isUncertain: false,
          isInvalidReason: false,
          isAuthError: false,
        };
      }
    }

    if (status === 404) {
      return {
        message:
          operation === 'reconcile'
            ? VERIFICATION_PAYMENT_ERROR_MAP.TRANSACTION_NOT_FOUND
            : VERIFICATION_PAYMENT_ERROR_MAP.VERIFICATION_NOT_FOUND,
        isConflict: false,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: false,
      };
    }

    if (status === 409) {
      return {
        message:
          body?.message ||
          (operation === 'reconcile'
            ? VERIFICATION_PAYMENT_ERROR_MAP.PAYMENT_CONFLICT
            : VERIFICATION_PAYMENT_ERROR_MAP.VERIFICATION_CONFLICT),
        isConflict: true,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: false,
      };
    }

    if (body?.message && typeof body.message === 'string') {
      return {
        message: body.message,
        isConflict: false,
        isUncertain: false,
        isInvalidReason: false,
        isAuthError: false,
      };
    }
  }

  return {
    message:
      operation === 'reconcile'
        ? 'Không thể đối soát giao dịch thanh toán. Vui lòng thử lại.'
        : 'Không thể khôi phục lịch thẩm định. Vui lòng thử lại.',
    isConflict: false,
    isUncertain: false,
    isInvalidReason: false,
    isAuthError: false,
  };
}

export function mergeSpecializationIdsForAdd(
  existing: Pick<Specialization, 'id'>[],
  newSpecializationId: string
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of existing) {
    if (item.id && !seen.has(item.id)) {
      seen.add(item.id);
      result.push(item.id);
    }
  }
  if (newSpecializationId && !seen.has(newSpecializationId)) {
    seen.add(newSpecializationId);
    result.push(newSpecializationId);
  }
  return result;
}

export function isBookingRecoveryEligible(
  detail: ProjectVerificationDetailResponse,
  transactionId: string,
  reconcileResult?: TransactionResponse | null,
  nowMs: number = Date.now()
): boolean {
  const { verification, project, payments, assignments, finalResult } = detail;

  const targetPayment = payments.find((p) => p.transactionId === transactionId);
  if (!targetPayment) return false;

  // 1. Transaction must be Success, under booking review, and match verification packageId
  if (reconcileResult) {
    if (reconcileResult.status !== VerificationPaymentStatus.Success) return false;
    if (!reconcileResult.requiresReview) return false;
    if (
      !reconcileResult.diagnosticCode ||
      !BOOKING_REVIEW_DIAGNOSTIC_CODES.has(reconcileResult.diagnosticCode)
    ) {
      return false;
    }
    const txPackageId = reconcileResult.packageId || targetPayment.packageId;
    if (
      !txPackageId ||
      !detail.packageId ||
      txPackageId.toLowerCase() !== detail.packageId.toLowerCase()
    ) {
      return false;
    }
  } else {
    if (targetPayment.status !== VerificationPaymentStatus.Success) return false;
    if (!targetPayment.requiresManualReview) return false;
    if (
      !targetPayment.failureReason ||
      !BOOKING_REVIEW_DIAGNOSTIC_CODES.has(targetPayment.failureReason)
    ) {
      return false;
    }
    if (
      !targetPayment.packageId ||
      !detail.packageId ||
      targetPayment.packageId.toLowerCase() !== detail.packageId.toLowerCase()
    ) {
      return false;
    }
  }

  // 2. Verification must be Pending, booking Held or Expired, have reservationId, and future valid schedule
  if (verification.status !== ProjectVerificationStatus.Pending) return false;
  if (
    verification.bookingStatus !== VerificationBookingStatus.Held &&
    verification.bookingStatus !== VerificationBookingStatus.Expired
  ) {
    return false;
  }
  if (!verification.reservationId || !verification.reservationId.trim()) {
    return false;
  }
  if (!verification.scheduledStartAt || !verification.scheduledEndAt) {
    return false;
  }
  const startMs = new Date(verification.scheduledStartAt).getTime();
  const endMs = new Date(verification.scheduledEndAt).getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) return false;
  if (startMs <= nowMs || endMs <= startMs) return false;

  // 3. Project must be Completed; no meeting occurred; no assignments, reports, or finalization
  if (project.status !== BackendProjectStatus.Completed) return false;
  if (detail.meetingStartAt || detail.meetingEndAt) return false;
  if (assignments.length > 0) return false;
  if (assignments.some((a) => Boolean(a.report))) return false;
  if (
    finalResult &&
    (finalResult.finalizedAt ||
      finalResult.finalizedByUserId ||
      (finalResult.reports && finalResult.reports.length > 0))
  ) {
    return false;
  }

  // 4. No Pending or Success refund on this transaction; no other Pending or Success payment in same verification
  const hasBlockingRefund = (targetPayment.refunds || []).some(
    (r) =>
      r.status === VerificationPaymentStatus.Pending ||
      r.status === VerificationPaymentStatus.Success
  );
  if (hasBlockingRefund) return false;

  const hasOtherActiveOrCompletedPayment = payments.some(
    (other) =>
      other.transactionId !== transactionId &&
      (other.status === VerificationPaymentStatus.Pending ||
        other.status === VerificationPaymentStatus.Success)
  );
  if (hasOtherActiveOrCompletedPayment) return false;

  return true;
}

export const BOOKING_NOT_CONFIRMED_ASSIGNMENT_MESSAGE =
  'Chỉ có những booking được xác nhận thanh toán thành công mới có thể phân công.';

export const VERIFICATOR_UNAVAILABLE_OR_INELIGIBLE_MESSAGE =
  'Thẩm định viên không hoạt động, không đủ điều kiện hoặc đang bị trùng lịch.';

export interface ParsedAssignVerificatorError {
  message: string;
  shouldResetPage?: boolean;
  shouldRefreshAvailability?: boolean;
}

type AssignErrorPayload = ApiErrorResponse & {
  detail?: string;
};

function extractAssignErrorDetails(error: unknown): {
  status?: number;
  code: string;
  firstMessage: string;
  combinedText: string;
} {
  if (!axios.isAxiosError(error)) {
    return { code: '', firstMessage: '', combinedText: '' };
  }

  const status = error.response?.status;
  const raw = error.response?.data as AssignErrorPayload | string | undefined;

  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    return { status, code: '', firstMessage: trimmed, combinedText: trimmed };
  }

  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const code = typeof raw.code === 'string' ? raw.code.trim() : '';
    const validationFirst =
      raw.errors && typeof raw.errors === 'object'
        ? Object.values(raw.errors).flat().find((item) => typeof item === 'string' && item.trim()) || ''
        : '';
    const candidates = [
      typeof raw.message === 'string' ? raw.message.trim() : '',
      typeof raw.detail === 'string' ? raw.detail.trim() : '',
      typeof raw.error === 'string' ? raw.error.trim() : '',
      validationFirst.trim(),
      typeof raw.title === 'string' ? raw.title.trim() : '',
    ].filter(Boolean);

    const allValidationTexts =
      raw.errors && typeof raw.errors === 'object'
        ? Object.values(raw.errors).flat().filter((item): item is string => typeof item === 'string')
        : [];

    const combinedText = [code, ...candidates, ...allValidationTexts].filter(Boolean).join(' ');
    return {
      status,
      code,
      firstMessage: candidates[0] || '',
      combinedText,
    };
  }

  return { status, code: '', firstMessage: '', combinedText: '' };
}

export function translateAssignBookingErrorMessage(message: string): string {
  if (/BOOKING_NOT_CONFIRMED|only a booking confirmed by payment can be assigned/i.test(message)) {
    return BOOKING_NOT_CONFIRMED_ASSIGNMENT_MESSAGE;
  }
  if (/verificator is inactive,\s*ineligible or has a conflicting schedule/i.test(message)) {
    return VERIFICATOR_UNAVAILABLE_OR_INELIGIBLE_MESSAGE;
  }
  return message;
}

export function parseReplaceVerificatorError(
  error: unknown,
  fallbackMessage: string
): string {
  if (!axios.isAxiosError(error)) {
    if (error instanceof Error && error.message) {
      return translateAssignBookingErrorMessage(error.message);
    }
    return fallbackMessage;
  }

  const { status, code, firstMessage, combinedText } = extractAssignErrorDetails(error);
  logTechnicalApiError('replace-verificator', status, code, firstMessage || error.message);

  if (code === 'UNAUTHORIZED' || status === 401) {
    return SPECIALIZATION_ERROR_MESSAGES.UNAUTHORIZED;
  }
  if (code === 'FORBIDDEN' || status === 403) {
    return SPECIALIZATION_ERROR_MESSAGES.FORBIDDEN;
  }

  if (
    code === 'BOOKING_NOT_CONFIRMED' ||
    /BOOKING_NOT_CONFIRMED|only a booking confirmed by payment can be assigned/i.test(combinedText)
  ) {
    return BOOKING_NOT_CONFIRMED_ASSIGNMENT_MESSAGE;
  }

  if (
    /verificator is inactive,\s*ineligible or has a conflicting schedule/i.test(combinedText)
  ) {
    return VERIFICATOR_UNAVAILABLE_OR_INELIGIBLE_MESSAGE;
  }

  if (code === 'VERIFICATOR_UNAVAILABLE' || combinedText.includes('VERIFICATOR_UNAVAILABLE')) {
    return VERIFICATOR_UNAVAILABLE_OR_INELIGIBLE_MESSAGE;
  }

  if (code === 'ASSIGNMENT_NOT_FOUND') {
    return SPECIALIZATION_ERROR_MESSAGES.ASSIGNMENT_NOT_FOUND;
  }
  if (code === 'ASSESSOR_NOT_FOUND') {
    return SPECIALIZATION_ERROR_MESSAGES.ASSESSOR_NOT_FOUND;
  }
  if (code === 'PROJECT_NOT_FOUND') {
    return SPECIALIZATION_ERROR_MESSAGES.PROJECT_NOT_FOUND;
  }
  if (code === 'SPECIALIZATION_REQUIRED') {
    return SPECIALIZATION_ERROR_MESSAGES.SPECIALIZATION_REQUIRED;
  }
  if (code === 'SPECIALIZATION_INACTIVE') {
    return SPECIALIZATION_ERROR_MESSAGES.SPECIALIZATION_INACTIVE;
  }
  if (code === 'INVALID_PAGINATION') {
    return SPECIALIZATION_ERROR_MESSAGES.INVALID_PAGINATION;
  }

  if (firstMessage) {
    return translateAssignBookingErrorMessage(firstMessage);
  }

  if (status === 404) {
    return SPECIALIZATION_ERROR_MESSAGES.ASSIGNMENT_NOT_FOUND;
  }
  if (status !== undefined && status >= 500) {
    return 'Máy chủ đang gặp sự cố. Vui lòng thử lại sau ít phút.';
  }
  if (error.code === 'ECONNABORTED' || error.message.toLowerCase().includes('timeout')) {
    return 'Kết nối tới máy chủ quá thời gian chờ (Timeout). Vui lòng thử lại.';
  }
  if (error.message === 'Network Error' || !error.response) {
    return 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra kết nối mạng.';
  }

  return fallbackMessage;
}

export function parseAssignVerificatorError(
  error: unknown,
  phase: 'load' | 'submit'
): ParsedAssignVerificatorError {
  if (!axios.isAxiosError(error)) {
    return {
      message:
        phase === 'load'
          ? 'Lỗi kết nối khi tải danh sách chuyên gia thẩm định. Vui lòng thử lại.'
          : 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra lại kết nối mạng.',
    };
  }

  const { status, code, firstMessage, combinedText } = extractAssignErrorDetails(error);
  logTechnicalApiError(`assign-verificator:${phase}`, status, code, firstMessage || error.message);

  if (code === 'UNAUTHORIZED' || status === 401) {
    return {
      message: SPECIALIZATION_ERROR_MESSAGES.UNAUTHORIZED,
    };
  }

  if (code === 'FORBIDDEN' || status === 403) {
    return {
      message: SPECIALIZATION_ERROR_MESSAGES.FORBIDDEN,
    };
  }

  if (
    code === 'BOOKING_NOT_CONFIRMED' ||
    /BOOKING_NOT_CONFIRMED|only a booking confirmed by payment can be assigned/i.test(combinedText)
  ) {
    return { message: BOOKING_NOT_CONFIRMED_ASSIGNMENT_MESSAGE };
  }

  if (/verificator is inactive,\s*ineligible or has a conflicting schedule/i.test(combinedText)) {
    return {
      message: VERIFICATOR_UNAVAILABLE_OR_INELIGIBLE_MESSAGE,
      shouldRefreshAvailability: phase === 'submit',
    };
  }

  if (code === 'PAYMENT_REQUIRED' || combinedText.includes('PAYMENT_REQUIRED')) {
    return { message: 'Hồ sơ thẩm định chưa hoàn tất thanh toán phí thẩm định.' };
  }

  if (code === 'SPECIALIZATION_REQUIRED' || combinedText.includes('SPECIALIZATION_REQUIRED')) {
    return { message: SPECIALIZATION_ERROR_MESSAGES.SPECIALIZATION_REQUIRED };
  }

  if (code === 'SPECIALIZATION_INACTIVE' || combinedText.includes('SPECIALIZATION_INACTIVE')) {
    return { message: SPECIALIZATION_ERROR_MESSAGES.SPECIALIZATION_INACTIVE };
  }

  if (code === 'INVALID_SPECIALIZATION') {
    return { message: SPECIALIZATION_ERROR_MESSAGES.INVALID_SPECIALIZATION_PROJECT };
  }

  if (code === 'PROJECT_NOT_FOUND') {
    return { message: SPECIALIZATION_ERROR_MESSAGES.PROJECT_NOT_FOUND };
  }

  if (code === 'ASSESSOR_NOT_FOUND') {
    return { message: SPECIALIZATION_ERROR_MESSAGES.ASSESSOR_NOT_FOUND };
  }

  if (code === 'ASSIGNMENT_NOT_FOUND') {
    return { message: SPECIALIZATION_ERROR_MESSAGES.ASSIGNMENT_NOT_FOUND };
  }

  if (status === 409) {
    if (
      phase === 'submit' &&
      (code === 'VERIFICATOR_UNAVAILABLE' || combinedText.includes('VERIFICATOR_UNAVAILABLE'))
    ) {
      return {
        message: 'Chuyên gia được chọn không còn khả dụng cho lịch này. Vui lòng chọn chuyên gia khác.',
        shouldRefreshAvailability: true,
      };
    }
    if (
      code === 'ASSIGNMENT_EXISTS' ||
      code === 'ASSIGNMENT_CONFLICT' ||
      combinedText.includes('ASSIGNMENT_EXISTS') ||
      combinedText.includes('ASSIGNMENT_CONFLICT')
    ) {
      return {
        message: 'Hồ sơ đã được phân công hoặc có xung đột phân công. Vui lòng tải lại dữ liệu.',
      };
    }
    if (
      code === 'INVALID_VERIFICATION_SCHEDULE' ||
      combinedText.includes('INVALID_VERIFICATION_SCHEDULE')
    ) {
      return {
        message: 'Lịch hẹn thẩm định không hợp lệ hoặc đã qua thời gian bắt đầu.',
      };
    }
    if (code === 'VERIFICATION_LOCKED' || combinedText.includes('VERIFICATION_LOCKED')) {
      return { message: 'Hồ sơ thẩm định hiện đang bị khóa xử lý.' };
    }
    if (code === 'REPORT_EXISTS' || combinedText.includes('REPORT_EXISTS')) {
      return { message: 'Hồ sơ này đã có báo cáo thẩm định, không thể tạo phân công mới.' };
    }

    return {
      message:
        firstMessage ||
        (phase === 'load'
          ? 'Không thể tải danh sách chuyên gia phù hợp do xung đột nghiệp vụ.'
          : 'Phân công không thành công do xung đột điều kiện nghiệp vụ.'),
    };
  }

  if (status === 404) {
    return {
      message:
        phase === 'load'
          ? 'Dự án hoặc hồ sơ thẩm định không còn tồn tại trên hệ thống.'
          : 'Hồ sơ thẩm định hoặc dự án không còn tồn tại trên hệ thống.',
    };
  }

  if (status === 400 && code === 'INVALID_PAGINATION') {
    return {
      message: SPECIALIZATION_ERROR_MESSAGES.INVALID_PAGINATION,
      shouldResetPage: true,
    };
  }

  if (firstMessage) {
    return { message: firstMessage };
  }

  if (status !== undefined && status >= 500) {
    return { message: 'Máy chủ đang gặp sự cố. Vui lòng thử lại sau ít phút.' };
  }

  if (error.code === 'ECONNABORTED' || error.message.toLowerCase().includes('timeout')) {
    return { message: 'Kết nối tới máy chủ quá thời gian chờ (Timeout). Vui lòng thử lại.' };
  }

  if (error.message === 'Network Error' || !error.response) {
    return { message: 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra kết nối mạng.' };
  }

  return {
    message:
      phase === 'load'
        ? 'Không thể tải danh sách chuyên gia thẩm định phù hợp.'
        : 'Lỗi kết nối máy chủ hoặc quá thời gian chờ. Vui lòng kiểm tra lại trạng thái trước khi gửi lại.',
  };
}

export function formatCriterionWeight(
  weight: number | null | undefined,
  allWeights?: Array<number | null | undefined>
): string {
  if (weight === null || weight === undefined || typeof weight !== 'number' || Number.isNaN(weight)) {
    return '—';
  }

  const validWeights = (allWeights || []).filter(
    (w): w is number => typeof w === 'number' && !Number.isNaN(w) && w > 0
  );

  const isFractionalScale =
    validWeights.length > 0
      ? validWeights.every((w) => w <= 1) &&
        validWeights.reduce((sum, w) => sum + w, 0) <= 1.01
      : weight > 0 && weight < 1;

  const percent = isFractionalScale ? weight * 100 : weight;
  const rounded = Number(percent.toFixed(2));
  return `${rounded}%`;
}
