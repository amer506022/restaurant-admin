import { collection, query, where, orderBy, onSnapshot, doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from './firebase';

const RESTAURANT_ID = process.env.REACT_APP_RESTAURANT_ID || 'default';

export const listenToNewOrders = (callback) => {
  const q = query(
    collection(db, 'restaurants', RESTAURANT_ID, 'orders'),
    where('status', 'in', ['new', 'inPrep']),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(q, (snap) => {
    callback(snap.docs.map(d => ({ id: d.id, ...d.data() })));
  });
};

export const listenToFinishedOrders = (callback) => {
  const q = query(
    collection(db, 'restaurants', RESTAURANT_ID, 'orders'),
    where('status', '==', 'done'),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(q, (snap) => {
    callback(snap.docs.map(d => ({ id: d.id, ...d.data() })));
  });
};

export const listenToTrashOrders = (callback) => {
  const q = query(
    collection(db, 'restaurants', RESTAURANT_ID, 'orders'),
    where('status', '==', 'trash'),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(q, (snap) => {
    callback(snap.docs.map(d => ({ id: d.id, ...d.data() })));
  });
};

export const markOrderDone = async (orderId) => {
  await updateDoc(doc(db, 'restaurants', RESTAURANT_ID, 'orders', orderId), {
    status: 'done', updatedAt: serverTimestamp()
  });
};

export const moveOrderToTrash = async (orderId) => {
  await updateDoc(doc(db, 'restaurants', RESTAURANT_ID, 'orders', orderId), {
    status: 'trash', updatedAt: serverTimestamp()
  });
};

export const restoreOrder = async (orderId) => {
  await updateDoc(doc(db, 'restaurants', RESTAURANT_ID, 'orders', orderId), {
    status: 'new', updatedAt: serverTimestamp()
  });
};

export const updateOrder = async (orderId, data) => {
  await updateDoc(doc(db, 'restaurants', RESTAURANT_ID, 'orders', orderId), {
    ...data, updatedAt: serverTimestamp()
  });
};

export const updateRestaurantStatus = async (status) => {
  await updateDoc(doc(db, 'restaurants', RESTAURANT_ID), {
    status, updatedAt: serverTimestamp()
  });
};