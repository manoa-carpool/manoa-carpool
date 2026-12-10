'use client';

import type { ReactNode } from 'react';
import { Tab, Tabs } from 'react-bootstrap';

type AdminTabsProps = {
  users: ReactNode;
  reports: ReactNode;
  ratings: ReactNode;
};

const AdminTabs = ({ users, reports, ratings }: AdminTabsProps) => (
  <Tabs id="admin-tabs" defaultActiveKey="users" className="mb-3">
    <Tab eventKey="users" title="Users">{users}</Tab>
    <Tab eventKey="reports" title="Reports">{reports}</Tab>
    <Tab eventKey="ratings" title="Ratings">{ratings}</Tab>
  </Tabs>
);

export default AdminTabs;
