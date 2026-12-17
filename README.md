# GigConnect – From Skills to Opportunities

**Good work deserves the right connection.**

GigConnect is a web-based freelancing marketplace that connects clients with skilled freelancers through a flexible and structured hiring experience.

Unlike traditional platforms that focus on a single hiring approach, GigConnect brings together two ways of finding work:

- **Service-Based Hiring:** Explore predefined freelance services and connect with professionals offering the skills you need.
- **Project-Based Hiring:** Post custom projects with specific requirements and budget ranges, allowing freelancers to submit proposals with their expected pricing and delivery timelines.

By combining both approaches, GigConnect aims to make freelance hiring more accessible, transparent, and convenient.

---

## Key Features

### 1. Dual Hiring Workflows
- Browse and explore freelance services.
- Discover projects posted by clients.
- Support both predefined services and custom project requirements.

### 2. Client Features
- Register and log in as a client.
- Post projects with detailed descriptions.
- Specify project categories, required skills, budgets, and deadlines.
- View submitted proposals.
- Review freelancer offers and manage project decisions.
- Access client dashboards and project listings.

### 3. Freelancer Features
- Register and log in as a freelancer.
- Explore available projects.
- Submit proposals with proposed budgets and delivery timelines.
- Track submitted proposals and their statuses.
- Showcase available services.

### 4. Proposal Management
- Budget-based proposal submission.
- Structured proposal details for easier comparison.
- Proposal status management.
- Project assignment through client selection.

### 5. Authentication and Navigation
- Role-based user experiences.
- Protected application routes.
- Authentication context management.
- Persistent client-side preferences.

### 6. User Interface
- Responsive and user-friendly interface.
- Reusable React components.
- Consistent navigation.
- Light and dark theme support.

---

## How GigConnect Works

### Client Workflow

1. Register or log in as a client.
2. Explore available services or post a project.
3. Receive proposals from interested freelancers.
4. Compare proposed budgets and delivery timelines.
5. Select a suitable freelancer.
6. Proceed with project assignment.

### Freelancer Workflow

1. Register or log in as a freelancer.
2. Explore available opportunities.
3. Find projects matching your skills.
4. Submit a proposal with pricing and delivery details.
5. Track proposal status.
6. Get selected for a project.

---

## Technology Stack

| Technology | Purpose |
|---|---|
| React.js | Frontend development |
| Vite | Development server and build tool |
| JavaScript | Application functionality |
| React Router | Navigation and routing |
| CSS3 | Styling and responsive design |
| JSON Server | Mock REST API |
| JSON | Data storage |
| Context API | Global state management |
| Local Storage | Persistent client-side data |
| Git & GitHub | Version control and collaboration |

---

## Project Structure

```text
GigConnect/
│
├── src/
│   ├── assets/             # Images and static assets
│   ├── components/         # Reusable UI components
│   ├── context/            # Authentication and theme context
│   ├── data/               # Application data
│   ├── pages/              # Application pages
│   ├── utils/              # Utility functions
│   │
│   ├── App.css             # Main application styling
│   ├── App.jsx             # Main application component
│   ├── index.css           # Global styles
│   └── main.jsx             # Application entry point
│
├── chatMiddleware.cjs      # Chat-related middleware
├── db.json                 # Mock database
├── json-server.json        # JSON Server configuration
├── index.html              # HTML entry point
├── eslint.config.js        # ESLint configuration
├── package.json            # Dependencies and scripts
├── package-lock.json       # Dependency lock file
└── README.md               # Project documentation
```

---

## Getting Started

Follow these instructions to run GigConnect on your local machine.

### Prerequisites

Make sure you have the following installed:

- [Node.js](https://nodejs.org/)
- npm (comes with Node.js)
- [Git](https://git-scm.com/)
- A code editor such as Visual Studio Code.

### Installation

**1. Clone the repository**

```bash
git clone https://github.com/jas0045billing-prog/GigConnect-FEE-II.git
```

**2. Navigate to the project directory**

```bash
cd GigConnect-FEE-II
```

**3. Install dependencies**

```bash
npm install
```

**4. Start the JSON Server**

Open a terminal and execute:

```bash
npm run server
```

The mock REST API will be available at:

`http://localhost:5000`

**5. Start the React development server**

Open a second terminal in the project directory and execute:

```bash
npm run dev
```

Vite will provide a local development URL, usually:

`http://localhost:5173`

Open this URL in your browser to access GigConnect.

**Note:** Both the JSON Server and React development server should be running simultaneously.

---

## Available Scripts

| Command | Description |
|---|---|
| `npm run dev` | Starts the Vite development server |
| `npm run build` | Builds the application for production |
| `npm run lint` | Runs ESLint to check code quality |
| `npm run preview` | Previews the production build |
| `npm run server` | Starts JSON Server on port 5000 |

---

## Learning Outcomes

Developing GigConnect provided practical experience with:

- Component-based frontend development using React.
- Managing application state using Context API.
- Implementing client-side routing with React Router.
- Working with REST APIs and Fetch API.
- Handling application data using JSON Server.
- Implementing authentication and protected routes.
- Managing collaborative development using Git and GitHub.
- Organizing a frontend application into reusable components.

---

## Future Scope

Potential improvements to GigConnect include:

- Real-time client–freelancer messaging.
- Advanced freelancer search and filtering.
- Enhanced freelancer portfolios.
- Reviews and reputation management.
- Detailed project progress tracking.
- Administrative dashboard for platform monitoring and dispute management.
- Integration with a production database and backend.

---

## Contributing

Contributions and suggestions are welcome!

1. Fork the repository.
2. Create a new feature branch.
3. Commit your changes.
4. Push the branch to GitHub.
5. Open a Pull Request.

---

## Academic Project

GigConnect is developed as part of the **Frontend Engineering (FEE-II)** academic project at **Chitkara University**.

---

**GigConnect – Good work deserves the right connection.**