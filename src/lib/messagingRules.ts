export type DirectConversationState = 'PENDING' | 'ACCEPTED' | 'DECLINED';

export type DirectConversationAccess = {
  userAId: number;
  userBId: number;
  requestedById: number;
  status: DirectConversationState;
};

export function publicDisplayName(user: { firstName: string; lastName: string }) {
  const firstName = user.firstName.trim();
  const lastInitial = user.lastName.trim().charAt(0);
  return `${firstName}${lastInitial ? ` ${lastInitial}.` : ''}`;
}

export function canonicalParticipants(firstId: number, secondId: number) {
  return firstId < secondId
    ? { userAId: firstId, userBId: secondId }
    : { userAId: secondId, userBId: firstId };
}

export function isConversationParticipant(conversation: DirectConversationAccess, userId: number) {
  return conversation.userAId === userId || conversation.userBId === userId;
}

export function canReadDirectMessages(conversation: DirectConversationAccess, userId: number) {
  return conversation.status === 'ACCEPTED' && isConversationParticipant(conversation, userId);
}

export function canRespondToRequest(conversation: DirectConversationAccess, userId: number) {
  return conversation.status === 'PENDING'
    && isConversationParticipant(conversation, userId)
    && conversation.requestedById !== userId;
}
