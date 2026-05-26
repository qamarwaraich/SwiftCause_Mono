const admin = require('firebase-admin');

const assertOrgActive = async (orgId, orgDoc = null) => {
  const doc = orgDoc || (await admin.firestore().collection('organizations').doc(orgId).get());

  if (!doc.exists) {
    const error = new Error('Organisation not found');
    error.httpStatus = 404;
    throw error;
  }

  const status = doc.data().approval_status;
  if (status !== 'active') {
    const error = new Error('Organisation is not active');
    error.httpStatus = 403;
    throw error;
  }
};

module.exports = { assertOrgActive };
