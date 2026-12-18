import { Link } from "react-router-dom";

function GigCard({ gig }) {
  return (
    <div className="gig-card">
      <div className="gig-content">
        <p className="category">{gig.category_name}</p>

        <h3>{gig.gig_title}</h3>

        <p>By {gig.freelancer_name}</p>

        <div className="gig-bottom">
          <span>From ₹{gig.price}</span>

          <Link to={`/gig/${gig.gig_id}`}>
            View Gig
          </Link>
        </div>
      </div>
    </div>
  );
}

export default GigCard;