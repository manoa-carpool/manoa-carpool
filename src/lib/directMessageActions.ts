'use server';

import { DirectConversationStatus, type Prisma } from '@prisma/client';
import { toResult } from '@/lib/actionResult';
import { auth } from './auth';
import { prisma } from './prisma';
import {
  canReadDirectMessages,
  canRespondToRequest,
  canonicalParticipants,
  publicDisplayName,
} from './messagingRules';
import { DirectMessageSchema, MessageSearchSchema } from './validationSchemas';

const SEARCH_LIMIT = 20;
const MESSAGE_HISTORY_LIMIT = 100;

async function signedInUser() {
  const email = (await auth())?.user?.email;
  if (!email) throw new Error('Please sign in again.');
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (!user) throw new Error('Please sign in again.');
  return user;
}

async function findUsersAction(input: { query: string }) {
  const { query } = await MessageSearchSchema.validate(input, { stripUnknown: true });
  const me = await signedInUser();
  if (!query) return [];
  const nameSearch: Prisma.UserWhereInput[] = [
    { firstName: { contains: query, mode: 'insensitive' } },
  ];
  if (query.length === 1) {
    nameSearch.push({ lastName: { startsWith: query, mode: 'insensitive' } });
  }
  const users = await prisma.user.findMany({
    where: {
      id: { not: me.id },
      email: { endsWith: '@hawaii.edu', mode: 'insensitive' },
      firstName: { not: '' },
      OR: nameSearch,
    },
    select: { id: true, firstName: true, lastName: true },
    orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
    take: SEARCH_LIMIT,
  });
  return users.map((user) => ({ id: user.id, name: publicDisplayName(user) }));
}

async function requestConversationAction(otherUserId: number) {
  const me = await signedInUser();
  if (!Number.isSafeInteger(otherUserId) || otherUserId < 1 || otherUserId === me.id) {
    throw new Error('Choose another registered user.');
  }
  const other = await prisma.user.findUnique({
    where: { id: otherUserId },
    select: { id: true, firstName: true, email: true },
  });
  if (!other?.firstName.trim() || !/@hawaii\.edu$/i.test(other.email)) {
    throw new Error('That person cannot be found by their public name.');
  }

  const pair = canonicalParticipants(me.id, other.id);
  const existing = await prisma.directConversation.findUnique({
    where: { userAId_userBId: pair },
    select: { id: true, status: true },
  });
  if (existing) {
    if (existing.status === DirectConversationStatus.DECLINED) {
      await prisma.$transaction([
        prisma.directMessage.deleteMany({ where: { conversationId: existing.id } }),
        prisma.directConversation.update({
          where: { id: existing.id },
          data: {
            status: DirectConversationStatus.PENDING,
            requestedById: me.id,
            userAReadAt: null,
            userBReadAt: null,
          },
        }),
      ]);
      return { id: existing.id, status: DirectConversationStatus.PENDING };
    }
    return existing;
  }

  const conversation = await prisma.directConversation.create({
    data: { ...pair, requestedById: me.id },
    select: { id: true, status: true },
  });
  return conversation;
}

async function respondToConversationAction(conversationId: number, accept: boolean) {
  const me = await signedInUser();
  if (!Number.isSafeInteger(conversationId) || conversationId < 1) throw new Error('Conversation not found.');
  const conversation = await prisma.directConversation.findUnique({
    where: { id: conversationId },
    select: { id: true, userAId: true, userBId: true, requestedById: true, status: true },
  });
  if (!conversation || !canRespondToRequest(conversation, me.id)) {
    throw new Error('Only the invited recipient can respond to this request.');
  }
  const update = await prisma.directConversation.updateMany({
    where: {
      id: conversation.id,
      status: DirectConversationStatus.PENDING,
      requestedById: conversation.requestedById,
      ...(conversation.userAId === me.id ? { userAId: me.id } : { userBId: me.id }),
    },
    data: { status: accept ? DirectConversationStatus.ACCEPTED : DirectConversationStatus.DECLINED },
  });
  if (!update.count) throw new Error('This request has already been answered.');
}

async function getMyConversationsAction() {
  const me = await signedInUser();
  const rows = await prisma.directConversation.findMany({
    where: { OR: [{ userAId: me.id }, { userBId: me.id }] },
    orderBy: { updatedAt: 'desc' },
    select: {
      id: true,
      userAId: true,
      userBId: true,
      requestedById: true,
      status: true,
      userAReadAt: true,
      userBReadAt: true,
      userA: { select: { firstName: true, lastName: true } },
      userB: { select: { firstName: true, lastName: true } },
      messages: { orderBy: { createdAt: 'desc' }, take: 1, select: { body: true, createdAt: true } },
    },
  });
  const conversations = await Promise.all(rows.map(async (row) => {
    const readAt = row.userAId === me.id ? row.userAReadAt : row.userBReadAt;
    const unread = row.status === DirectConversationStatus.ACCEPTED
      ? await prisma.directMessage.count({
        where: {
          conversationId: row.id,
          senderId: { not: me.id },
          ...(readAt ? { createdAt: { gt: readAt } } : {}),
        },
      })
      : 0;
    const other = row.userAId === me.id ? row.userB : row.userA;
    return {
      id: row.id,
      name: publicDisplayName(other) || 'Carpool member',
      status: row.status,
      incomingRequest: row.status === DirectConversationStatus.PENDING && row.requestedById !== me.id,
      preview: row.messages[0]?.body ?? '',
      latestAt: row.messages[0]?.createdAt.toISOString() ?? null,
      unread,
    };
  }));
  return {
    conversations,
    unread: conversations.reduce((total, conversation) => (
      total + conversation.unread + (conversation.incomingRequest ? 1 : 0)
    ), 0),
  };
}

async function getUnreadDirectMessageCountAction() {
  const me = await signedInUser();
  const conversations = await prisma.directConversation.findMany({
    where: { OR: [{ userAId: me.id }, { userBId: me.id }] },
    select: {
      id: true,
      userAId: true,
      requestedById: true,
      status: true,
      userAReadAt: true,
      userBReadAt: true,
    },
  });
  const counts = await Promise.all(conversations.map(async (conversation) => {
    const incomingRequest = conversation.status === DirectConversationStatus.PENDING
      && conversation.requestedById !== me.id;
    if (conversation.status !== DirectConversationStatus.ACCEPTED) return incomingRequest ? 1 : 0;
    const readAt = conversation.userAId === me.id ? conversation.userAReadAt : conversation.userBReadAt;
    const unread = await prisma.directMessage.count({
      where: {
        conversationId: conversation.id,
        senderId: { not: me.id },
        ...(readAt ? { createdAt: { gt: readAt } } : {}),
      },
    });
    return unread + Number(incomingRequest);
  }));
  return counts.reduce((total, count) => total + count, 0);
}

async function getDirectMessagesAction(conversationId: number) {
  const me = await signedInUser();
  if (!Number.isSafeInteger(conversationId) || conversationId < 1) throw new Error('Conversation not found.');
  const conversation = await prisma.directConversation.findUnique({
    where: { id: conversationId },
    select: {
      id: true,
      userAId: true,
      userBId: true,
      requestedById: true,
      status: true,
      userA: { select: { firstName: true, lastName: true } },
      userB: { select: { firstName: true, lastName: true } },
    },
  });
  if (!conversation || !canReadDirectMessages(conversation, me.id)) {
    throw new Error('This conversation is not available.');
  }
  const readAt = new Date();
  await prisma.directConversation.update({
    where: { id: conversation.id },
    data: conversation.userAId === me.id ? { userAReadAt: readAt } : { userBReadAt: readAt },
  });
  const messages = await prisma.directMessage.findMany({
    where: { conversationId: conversation.id },
    orderBy: { createdAt: 'desc' },
    take: MESSAGE_HISTORY_LIMIT,
    select: { id: true, senderId: true, body: true, createdAt: true },
  });
  messages.reverse();
  const other = conversation.userAId === me.id ? conversation.userB : conversation.userA;
  return {
    conversationId: conversation.id,
    name: publicDisplayName(other) || 'Carpool member',
    messages: messages.map((message) => ({
      id: message.id,
      mine: message.senderId === me.id,
      body: message.body,
      createdAt: message.createdAt.toISOString(),
    })),
  };
}

async function sendDirectMessageAction(conversationId: number, text: string) {
  const me = await signedInUser();
  if (!Number.isSafeInteger(conversationId) || conversationId < 1) throw new Error('Conversation not found.');
  const { body } = await DirectMessageSchema.validate({ body: String(text ?? '') }, { stripUnknown: true });
  const conversation = await prisma.directConversation.findUnique({
    where: { id: conversationId },
    select: { id: true, userAId: true, userBId: true, requestedById: true, status: true },
  });
  if (!conversation || !canReadDirectMessages(conversation, me.id)) {
    throw new Error('This conversation is not available.');
  }
  await prisma.$transaction([
    prisma.directMessage.create({ data: { conversationId: conversation.id, senderId: me.id, body } }),
    prisma.directConversation.update({ where: { id: conversation.id }, data: { updatedAt: new Date() } }),
  ]);
}

export async function findMessageUsers(...args: Parameters<typeof findUsersAction>) {
  return toResult(() => findUsersAction(...args));
}
export async function requestDirectConversation(...args: Parameters<typeof requestConversationAction>) {
  return toResult(() => requestConversationAction(...args));
}
export async function respondToDirectConversation(conversationId: number, accept: boolean) {
  return toResult(() => respondToConversationAction(conversationId, accept));
}
export async function getMyDirectConversations(...args: Parameters<typeof getMyConversationsAction>) {
  return toResult(() => getMyConversationsAction(...args));
}
export async function getUnreadDirectMessageCount(...args: Parameters<typeof getUnreadDirectMessageCountAction>) {
  return toResult(() => getUnreadDirectMessageCountAction(...args));
}
export async function getDirectMessages(...args: Parameters<typeof getDirectMessagesAction>) {
  return toResult(() => getDirectMessagesAction(...args));
}
export async function sendDirectMessage(...args: Parameters<typeof sendDirectMessageAction>) {
  return toResult(() => sendDirectMessageAction(...args));
}
